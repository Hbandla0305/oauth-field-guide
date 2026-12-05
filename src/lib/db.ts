import { neon } from "@neondatabase/serverless";
import { createHash } from "node:crypto";
import ipaddr from "ipaddr.js";
import { StoredGuide, type Guide } from "./guide-schema";
import { LIMITS } from "./agent/config";
import { appDatabaseUrl } from "./database-url";

// The running app connects as app_runtime (APP_DATABASE_URL): read, insert and update on its two
// tables, nothing else. DATABASE_URL (the owner, managed by the Neon integration) is the fallback
// for local scripts and previews only: in production a missing APP_DATABASE_URL throws (./database-url).
const dbUrl = () => appDatabaseUrl();

export function databaseConfigured(): boolean {
  return Boolean(dbUrl());
}

function sql() {
  const url = dbUrl();
  if (!url) throw new Error("DATABASE_URL is not set");
  return neon(url);
}

export const SCHEMA = [
  `create table if not exists guides (
     slug text primary key,
     guide jsonb not null,
     input text not null,
     cost_usd numeric(10,6) not null default 0,
     created_at timestamptz not null default now()
   )`,
  // One row per live run. Spend is the sum of actual cost for settled runs
  // plus the reservation for runs still in flight (or that crashed).
  `create table if not exists runs (
     id uuid primary key default gen_random_uuid(),
     ip_hash text not null,
     input text not null,
     slug text,
     status text not null default 'running',
     reserved_usd numeric(10,6) not null,
     actual_usd numeric(10,6),
     firecrawl_credits integer not null default 0,
     error text,
     created_at timestamptz not null default now()
   )`,
  `create index if not exists runs_ip_time on runs (ip_hash, created_at)`,
  // "generate" for live guides, "chat" for questions asked inside a guide. Both share the spend cap.
  `alter table runs add column if not exists kind text not null default 'generate'`,
  // Stage-by-stage progress of a live run, so a reloaded page can pick up where it was.
  `alter table runs add column if not exists progress jsonb not null default '{}'::jsonb`,
];

// IPv6 users get a whole /64 from their provider, so limits apply per /64, not per address.
function rateKey(ip: string): string {
  if (!ipaddr.isValid(ip)) return ip;
  const addr = ipaddr.process(ip);
  return addr.kind() === "ipv6" ? `${(addr as ipaddr.IPv6).parts.slice(0, 4).map((p) => p.toString(16)).join(":")}::/64` : addr.toString();
}

export function hashIp(ip: string): string {
  const salt = process.env.IP_HASH_SALT;
  if (!salt && process.env.VERCEL_ENV === "production") throw new Error("IP_HASH_SALT must be set in production");
  return createHash("sha256").update(`${salt ?? "dev"}:${rateKey(ip)}`).digest("hex").slice(0, 32);
}

// Review state of a live guide, kept in the guide jsonb (no schema change). New saves are "pending"
// until a person approves them (scripts/review-guide.ts); guides saved before this field existed have
// none and count as approved. Pending guides open for whoever has the link, with a warning, and are
// left out of every listing, search and sitemap.
export type ReviewStatus = "pending" | "approved";
export type GeneratedGuide = Guide & { reviewStatus: ReviewStatus };

const reviewOf = (raw: unknown): ReviewStatus => (raw === "pending" ? "pending" : "approved");

export async function getGeneratedGuide(slug: string): Promise<GeneratedGuide | null> {
  if (!databaseConfigured()) return null;
  const rows = await sql()`select guide, guide->>'reviewStatus' as review from guides where slug = ${slug}`;
  if (!rows.length) return null;
  const parsed = StoredGuide.safeParse(rows[0].guide);
  return parsed.success ? { ...parsed.data, reviewStatus: reviewOf(rows[0].review) } : null;
}

// Approved guides only.
export async function listGeneratedGuides(limit = 12): Promise<GeneratedGuide[]> {
  if (!databaseConfigured()) return [];
  const rows = await sql()`select guide from guides where coalesce(guide->>'reviewStatus', 'approved') = 'approved' order by created_at desc limit ${limit}`;
  return rows.flatMap((r) => {
    const parsed = StoredGuide.safeParse(r.guide);
    return parsed.success ? [{ ...parsed.data, reviewStatus: "approved" as const }] : [];
  });
}

// Never overwrites: returns false if a guide with this slug already exists. Saved as pending review.
export async function saveGuide(guide: Guide, input: string, costUsd: number): Promise<boolean> {
  if (!guide.app.slug) throw new Error("Guide has no slug");
  const rows = await sql()`
    insert into guides (slug, guide, input, cost_usd) values (${guide.app.slug}, ${JSON.stringify({ ...guide, reviewStatus: "pending" })}, ${input}, ${costUsd})
    on conflict (slug) do nothing returning slug`;
  return rows.length > 0;
}

export type Reservation =
  | { ok: true; runId: string }
  | { ok: false; reason: "budget" | "daily_budget" | "ip_rate" | "ip_daily" | "daily_rate" };

type Kind = "generate" | "chat";

const KIND_LIMITS: Record<Kind, { reserve: number; perIpPerHour: number; perIpPerDay: number; perDay: number }> = {
  generate: { reserve: LIMITS.reservePerRunUsd, perIpPerHour: LIMITS.runsPerIpPerHour, perIpPerDay: LIMITS.runsPerIpPerDay, perDay: LIMITS.runsPerDay },
  chat: { reserve: LIMITS.chat.reservePerMessageUsd, perIpPerHour: LIMITS.chat.perIpPerHour, perIpPerDay: LIMITS.chat.perIpPerDay, perDay: LIMITS.chat.perDay },
};

// Who pays for a run's AI calls. "house": our keys, anonymous (the house dollar caps apply).
// "credits": our keys, paid for with the signed-in user's credits. "byok": the user's own key, so
// nothing is reserved against our budget. Only house runs count toward and are stopped by the dollar
// caps; every run keeps the per-IP rate limits. Stored in progress.payer (no schema change).
export type Payer = "house" | "credits" | "byok";

export function reserveRun(ipHash: string, input: string, payer: Payer = "house") {
  return reserve("generate", ipHash, input, payer);
}

export function reserveChat(ipHash: string, input: string, payer: Payer = "house") {
  return reserve("chat", ipHash, input, payer);
}

// Reserves worst-case spend for one run. The advisory lock serialises concurrent
// reservations so two requests can't both squeeze under the cap. Request counts are per kind.
// The house dollar caps (rolling 30 days, per day, per IP) count house runs only, with some of each
// day kept for chat; the global daily run count is a spend proxy, so it is a house cap too.
// Firecrawl credits per IP per day apply to every run, since every run reads pages on our account.
async function reserve(kind: Kind, ipHash: string, input: string, payer: Payer): Promise<Reservation> {
  const { reserve: houseAmount, perIpPerHour, perIpPerDay, perDay } = KIND_LIMITS[kind];
  const amount = payer === "byok" ? 0 : houseAmount;
  const house = payer === "house";
  const dailyCap = kind === "chat" ? LIMITS.dailyBudgetUsd : LIMITS.dailyBudgetUsd - LIMITS.chatHeadroomUsd;
  const firecrawlReserve = kind === "generate" ? LIMITS.firecrawl.reservePerRun : 0;
  const db = sql();
  const [, result] = await db.transaction([
    db`select pg_advisory_xact_lock(7203)`,
    db`
      with spend as (
        select
          coalesce(sum(coalesce(actual_usd, reserved_usd)), 0) as month,
          coalesce(sum(coalesce(actual_usd, reserved_usd)) filter (where created_at > now() - interval '1 day'), 0) as today
        from runs
        where created_at > now() - interval '30 days' and coalesce(progress->>'payer', 'house') = 'house'
      ), ip as (
        select
          count(*) filter (where kind = ${kind} and created_at > now() - interval '1 hour') as hour_n,
          count(*) filter (where kind = ${kind}) as day_n,
          coalesce(sum(actual_usd) filter (where coalesce(progress->>'payer', 'house') = 'house'), 0) as usd,
          coalesce(sum(case when status = 'running' and kind = 'generate' then ${LIMITS.firecrawl.reservePerRun} else firecrawl_credits end), 0) as firecrawl
        from runs where ip_hash = ${ipHash} and created_at > now() - interval '1 day'
      ), day as (
        select count(*) as n from runs
        where kind = ${kind} and created_at > now() - interval '1 day' and coalesce(progress->>'payer', 'house') = 'house'
      ), ins as (
        insert into runs (ip_hash, input, reserved_usd, kind, progress)
        select ${ipHash}, ${input}, ${amount}, ${kind}, ${JSON.stringify({ payer })}::jsonb
        from spend, ip, day
        where (not ${house}::boolean or (
                spend.month + ${amount} <= ${LIMITS.monthlyBudgetUsd}
            and spend.today + ${amount} <= ${dailyCap}
            and ip.usd < ${LIMITS.perIpUsdPerDay}
            and day.n < ${perDay}))
          and ip.hour_n < ${perIpPerHour}
          and ip.day_n < ${perIpPerDay}
          and (${kind}::text <> 'generate' or ip.firecrawl + ${firecrawlReserve} <= ${LIMITS.firecrawl.perIpPerDay})
        returning id
      )
      select (select id from ins) as id, spend.month, spend.today, ip.hour_n, ip.day_n as ip_day_n, ip.usd as ip_usd, ip.firecrawl as ip_firecrawl, day.n as day_n from spend, ip, day`,
  ]);
  const row = result[0];
  if (row.id) return { ok: true, runId: row.id };
  if (house && Number(row.month) + amount > LIMITS.monthlyBudgetUsd) return { ok: false, reason: "budget" };
  if (house && Number(row.today) + amount > dailyCap) return { ok: false, reason: "daily_budget" };
  if (Number(row.hour_n) >= perIpPerHour) return { ok: false, reason: "ip_rate" };
  if (Number(row.ip_day_n) >= perIpPerDay || (house && Number(row.ip_usd) >= LIMITS.perIpUsdPerDay) || (kind === "generate" && Number(row.ip_firecrawl) + firecrawlReserve > LIMITS.firecrawl.perIpPerDay)) {
    return { ok: false, reason: "ip_daily" };
  }
  return { ok: false, reason: "daily_rate" };
}

export async function settleRun(
  runId: string,
  actualUsd: number,
  status: "done" | "failed" | "rejected" | "cached" | "answered",
  slug: string | null,
  error?: string,
  firecrawlCredits = 0,
) {
  await sql()`
    update runs set actual_usd = ${actualUsd}, status = ${status}, slug = ${slug}, error = ${error ?? null}, firecrawl_credits = ${firecrawlCredits}
    where id = ${runId}`;
}

export async function recordProgress(runId: string, patch: Record<string, unknown>) {
  await sql()`update runs set progress = progress || ${JSON.stringify(patch)}::jsonb where id = ${runId}`;
}

export type RunStatus = { status: string; slug: string | null; progress: Record<string, unknown> };

export async function getRunStatus(runId: string): Promise<RunStatus | null> {
  const rows = await sql()`select status, slug, progress - 'payer' as progress from runs where id = ${runId} and kind = 'generate'`;
  return rows.length ? { status: rows[0].status, slug: rows[0].slug, progress: rows[0].progress ?? {} } : null;
}

// Credits already spent, plus a reservation for each run still in flight.
export async function firecrawlCreditsCommitted(): Promise<number> {
  const rows = await sql()`
    select coalesce(sum(case when status = 'running' and kind = 'generate' then ${LIMITS.firecrawl.reservePerRun} else firecrawl_credits end), 0) as total from runs`;
  return Number(rows[0].total);
}

// House spend over the rolling 30-day window the monthly cap uses.
export async function totalSpend(): Promise<number> {
  const rows = await sql()`
    select coalesce(sum(coalesce(actual_usd, reserved_usd)), 0) as total from runs
    where created_at > now() - interval '30 days' and coalesce(progress->>'payer', 'house') = 'house'`;
  return Number(rows[0].total);
}

// Review a live guide (scripts/review-guide.ts). Approve marks it listed; reject deletes the row,
// which needs the owner connection (app_runtime can't delete), so the script passes its own URL.
export async function setGuideReview(slug: string, status: "approved", url?: string): Promise<boolean> {
  const db = url ? neon(url) : sql();
  const rows = await db`update guides set guide = jsonb_set(guide, '{reviewStatus}', ${JSON.stringify(status)}::jsonb) where slug = ${slug} returning slug`;
  return rows.length > 0;
}

export async function deleteGeneratedGuide(slug: string, url: string): Promise<boolean> {
  const rows = await neon(url)`delete from guides where slug = ${slug} returning slug`;
  return rows.length > 0;
}
