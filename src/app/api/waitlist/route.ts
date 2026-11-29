import { NextRequest } from "next/server";
import { neon } from "@neondatabase/serverless";
import { z } from "zod";
import { WAITLIST_PLANS } from "@/app/pricing/config";
import { accountsLive, getSession } from "@/lib/auth";
import { signInPath } from "@/lib/credits";
import { crossSiteRefusal } from "@/lib/request-guard";
import { appDatabaseUrl } from "@/lib/database-url";
import { TOO_MANY_MESSAGE, takeUserRequest } from "@/lib/user-rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Waitlist for the paid options that have no checkout yet (migrations/0005_waitlist.sql).
// GET: the plans the signed-in user has joined. POST { plan }: join one; joining twice is a no-op.
// Until the table exists (or the app's role can't reach it) both answer 503, and the pricing page
// says "Waitlist isn't open yet".

const noStore = { "cache-control": "no-store" };
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: noStore });
const closed = () => json({ error: "The waitlist isn't open yet.", closed: true }, 503);

const PLAN_IDS = Object.keys(WAITLIST_PLANS) as [string, ...string[]];
const Body = z.object({ plan: z.enum(PLAN_IDS) });

// Same connection as the rest of the app: app_runtime (select + insert on this table only).
function sql() {
  const url = appDatabaseUrl();
  if (!url) return null;
  return neon(url);
}

async function owner(): Promise<{ userId: string } | { response: Response }> {
  if (!accountsLive()) return { response: json({ error: "Accounts aren't switched on yet." }, 404) };
  const session = await getSession();
  if (!session) return { response: json({ error: "Sign in to join the waitlist.", signIn: signInPath("/pricing") }, 401) };
  return { userId: session.user.id };
}

async function joined(db: NonNullable<ReturnType<typeof sql>>, userId: string): Promise<string[]> {
  const rows = (await db`select plan from waitlist where user_id = ${userId} order by created_at`) as { plan: string }[];
  // Only plans that are still on offer.
  return rows.map((r) => r.plan).filter((p) => p in WAITLIST_PLANS);
}

// 42P01: the table doesn't exist yet. 42501: the runtime role has no grant on it yet.
function logFailure(where: string, e: unknown) {
  const code = (e as { code?: string } | null)?.code;
  if (code === "42P01" || code === "42501") return;
  console.error(`waitlist ${where} failed`, e instanceof Error ? e.message : "unknown error");
}

export async function GET() {
  const who = await owner();
  if ("response" in who) return who.response;
  if (!(await takeUserRequest(who.userId, "waitlist-read"))) return json({ error: TOO_MANY_MESSAGE }, 429);
  const db = sql();
  if (!db) return closed();
  try {
    return json({ plans: await joined(db, who.userId) });
  } catch (e) {
    logFailure("lookup", e);
    return closed();
  }
}

export async function POST(req: NextRequest) {
  const refused = crossSiteRefusal(req);
  if (refused) return refused;
  const who = await owner();
  if ("response" in who) return who.response;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "That isn't a plan you can join the waitlist for." }, 400);
  if (!(await takeUserRequest(who.userId, "waitlist-join"))) return json({ error: TOO_MANY_MESSAGE }, 429);
  const db = sql();
  if (!db) return closed();
  try {
    await db`insert into waitlist (user_id, plan) values (${who.userId}, ${parsed.data.plan}) on conflict (user_id, plan) do nothing`;
    return json({ plans: await joined(db, who.userId) });
  } catch (e) {
    logFailure("join", e);
    return closed();
  }
}
