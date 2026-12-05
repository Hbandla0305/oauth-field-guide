// Credits for signed-in users (docs/PLAN-v2.md, P2), on the tables in migrations/0003_credits.sql
// and 0004_api_keys.sql. Only used once accounts are live (accountsLive() in ./auth: auth set up AND
// a sign-in method on); until then every AI feature runs on the anonymous per-IP limits and global
// spend ledger in ./db, exactly as before.
//
// The ledger is append-only. A balance is the sum of a user's rows. Every AI action costs credits:
//   hold   (-price, at the start; refused if the balance can't cover it)
//   settle (0, the hold already was the price) on success, or
//   refund (+price) on failure.
// A user with a verified OpenAI, Claude or Groq key of their own (./key-vault) pays nothing: the routes skip
// the hold entirely and write no ledger row (the ledger counts credits; the usage itself is still in
// the runs table, at $0 of our spend).
//
// Sign-up grants 5 credits once per email address, ever, and once per network per day. Both are
// checked against signup_grant (migrations/0006), which is not linked to the user table, so deleting
// an account and signing up again does not earn a second grant. The email is normalised first
// (normaliseEmail) and stored only as an HMAC. A refused grant is a zero-amount grant row whose reason
// says why ('signup-network-claimed', 'signup-email-claimed', 'signup-disposable'), so the app can
// explain. Disposable email domains get no grant; the account itself works as usual.
//
// The per-IP limits and the dollar spend cap in ./db stay on as a second safety net for our own
// AI bill. Slack and MCP have no signed-in user yet, so they stay on that anonymous budget only.
import { neon } from "@neondatabase/serverless";
import { createHmac, randomUUID } from "node:crypto";
import { appDatabaseUrl } from "./database-url";

// ---- Prices and rules (pure, unit-tested in scripts/credits-sim.ts) ----

export const SIGNUP_CREDITS = 5;
export const SIGNUP_SKIPPED_REASON = "signup-network-claimed";
export const EMAIL_CLAIMED_REASON = "signup-email-claimed";
export const DISPOSABLE_REASON = "signup-disposable";
export const SKIP_REASONS = [SIGNUP_SKIPPED_REASON, EMAIL_CLAIMED_REASON, DISPOSABLE_REASON] as const;
export type SkipReason = (typeof SKIP_REASONS)[number];
export const NETWORK_CLAIMED_MESSAGE = "Free credits were already claimed from this network today. Add your own API key to keep going.";
export const SKIP_MESSAGES: Record<SkipReason, string> = {
  [SIGNUP_SKIPPED_REASON]: NETWORK_CLAIMED_MESSAGE,
  [EMAIL_CLAIMED_REASON]: "Free credits were already claimed for this email address. Add your own AI provider key to keep going.",
  [DISPOSABLE_REASON]: "Free credits aren't available for temporary email addresses. Add your own AI provider key to keep going.",
};

// Price by outcome, in credits. With your own key, every action is 0.
export const PRICES = {
  question: 1, // a question about a guide
  draft: 1, // draft one document
  pack: 3, // the full review pack
  research: 3, // live research of a new app (/api/generate)
} as const;
export const BYOK_PRICE = 0;

export type CreditAction = keyof typeof PRICES;

export function chatAction(task: "draft" | "pack" | null | undefined): CreditAction {
  return task ?? "question";
}

export function priceOf(action: CreditAction): number {
  return PRICES[action];
}

export function creditLabel(n: number): string {
  return `${n} credit${n === 1 ? "" : "s"}`;
}

export function balanceOf(rows: readonly { amount: number }[]): number {
  return rows.reduce((sum, r) => sum + r.amount, 0);
}

export function canHold(balance: number, price: number): boolean {
  return Number.isInteger(price) && price > 0 && balance >= price;
}

// Whether a new account on this network gets the sign-up credits: no network known (grant), or no
// other account's sign-up grant from it in the last 24 hours. Mirrors SQL.grantSignup.
export function signupGrantAllowed(network: string | null, priorGrants: readonly { network: string | null; ageHours: number }[]): boolean {
  if (!network) return true;
  return !priorGrants.some((g) => g.network === network && g.ageHours < 24);
}

// ---- Who gets the sign-up grant (pure, checked in scripts/signup-grant-check.ts) ----

// One address, one grant: lowercase, trimmed; the +tag removed everywhere (almost every provider
// delivers name+tag to name); for Gmail, also the dots, and googlemail.com is gmail.com. Null when it
// isn't an address at all.
export function normaliseEmail(raw: string): string | null {
  const email = raw.trim().toLowerCase();
  const at = email.lastIndexOf("@");
  if (at < 1 || at === email.length - 1) return null;
  let local = email.slice(0, at);
  let domain = email.slice(at + 1).replace(/\.+$/, "");
  if (!domain) return null;
  local = local.split("+")[0];
  if (domain === "googlemail.com") domain = "gmail.com";
  if (domain === "gmail.com") local = local.replace(/\./g, "");
  return local ? `${local}@${domain}` : null;
}

// Well-known throwaway inbox services. Small on purpose: it stops the lazy farming, not every trick.
export const DISPOSABLE_DOMAINS: ReadonlySet<string> = new Set([
  "mailinator.com", "guerrillamail.com", "guerrillamail.net", "guerrillamail.org", "guerrillamailblock.com", "sharklasers.com",
  "grr.la", "10minutemail.com", "10minutemail.net", "temp-mail.org", "tempmail.com", "tempmail.net", "tempmailo.com",
  "temp-mail.io", "tempr.email", "throwawaymail.com", "yopmail.com", "yopmail.net", "yopmail.fr", "trashmail.com",
  "trashmail.net", "getnada.com", "nada.email", "dispostable.com", "maildrop.cc", "mailnesia.com", "mintemail.com",
  "mohmal.com", "fakeinbox.com", "emailondeck.com", "spamgourmet.com", "mailcatch.com", "moakt.com", "mytemp.email",
  "tempinbox.com", "discard.email", "burnermail.io", "33mail.com", "inboxkitten.com", "1secmail.com", "1secmail.net",
  "emailfake.com", "mail.tm", "linshiyouxiang.net", "spam4.me", "tmpmail.org", "tmpmail.net", "harakirimail.com",
]);

export function isDisposableEmail(normalised: string): boolean {
  const domain = normalised.slice(normalised.lastIndexOf("@") + 1);
  // Also catches subdomains (anything.mailinator.com).
  for (let d = domain; d.includes("."); d = d.slice(d.indexOf(".") + 1)) if (DISPOSABLE_DOMAINS.has(d)) return true;
  return false;
}

// HMAC-SHA256 of a normalised address, keyed with IP_HASH_SALT (the same secret as hashIp in ./db,
// required in production), so the database never holds an address it could reverse with a wordlist.
export function emailHash(normalised: string): string {
  const salt = process.env.IP_HASH_SALT;
  if (!salt && process.env.VERCEL_ENV === "production") throw new Error("IP_HASH_SALT must be set in production");
  return createHmac("sha256", salt ?? "dev").update(`email:${normalised}`).digest("hex");
}

export type GrantDecision = "signup" | SkipReason;

// The decision SQL.grantSignup makes, for a new account (one with no sign-up row yet). Order: a
// disposable address, then an address that already claimed, then the network rule.
export function signupDecision(input: { disposable: boolean; emailClaimed: boolean; network: string | null; priorGrants: readonly { network: string | null; ageHours: number }[] }): GrantDecision {
  if (input.disposable) return DISPOSABLE_REASON;
  if (input.emailClaimed) return EMAIL_CLAIMED_REASON;
  return signupGrantAllowed(input.network, input.priorGrants) ? "signup" : SIGNUP_SKIPPED_REASON;
}

// Same-site path for the sign-in page to send the user back to.
export function signInPath(next: string): string {
  return `/signin?next=${encodeURIComponent(next.startsWith("/") ? next : "/")}`;
}

const WHAT: Record<CreditAction, string> = {
  question: "A question",
  draft: "Drafting a document",
  pack: "A review pack",
  research: "Researching a new app",
};

export function outOfCreditsMessage(action: CreditAction, balance: number): string {
  return `You're out of credits. ${WHAT[action]} costs ${creditLabel(priceOf(action))} and you have ${creditLabel(Math.max(0, balance))}.`;
}

// ---- SQL (exported so scripts/credits-sim.ts can print exactly what runs) ----

export const SQL = {
  balance: `select coalesce(sum(amount), 0)::int as balance from credit_ledger where user_id = $1`,

  // Sign-up runs as one transaction of `lockNetwork`, `lockEmail`, then `grantSignup`. The advisory
  // locks are keyed by the network (namespace 7206) and the email hash (7207), so two sign-ups from
  // one network or one address at once run one after the other and the second sees the first's
  // grant. One statement then decides (signupDecision mirrors it): an account that already has a
  // sign-up row gets nothing new; a disposable address ($5) gets a zero row; so does an address
  // already in signup_grant, or a network that got a grant in the last 24 hours (signup_grant, and
  // the ledger for grants made before signup_grant existed). Otherwise the address is recorded in
  // signup_grant and the account gets 5 credits. If that insert loses a race on the address, the row
  // is a zero 'signup-email-claimed' instead. A null network (unknown IP) is never matched.
  lockNetwork: `select pg_advisory_xact_lock(7206, hashtext(coalesce($1::text, '')))`,
  lockEmail: `select pg_advisory_xact_lock(7207, hashtext($1::text))`,
  grantSignup: `with mine as (
  select 1 from credit_ledger where user_id = $1::text and kind = 'grant' and reason in ('signup', ${SKIP_REASONS.map((r) => `'${r}'`).join(", ")})
), claimed as (
  select
    exists (select 1 from signup_grant where email_hash = $4::text) as email,
    exists (select 1 from signup_grant where network_hash = $3::text and granted_at > now() - interval '24 hours')
      or exists (
        select 1 from credit_ledger
        where kind = 'grant' and reason = 'signup' and network_hash = $3::text and user_id <> $1::text and created_at > now() - interval '24 hours'
      ) as network
), decision as (
  select case when $5::boolean then '${DISPOSABLE_REASON}' when claimed.email then '${EMAIL_CLAIMED_REASON}' when claimed.network then '${SIGNUP_SKIPPED_REASON}' else 'signup' end as reason
  from claimed where not exists (select 1 from mine)
), recorded as (
  insert into signup_grant (email_hash, network_hash)
  select $4::text, $3::text from decision where decision.reason = 'signup'
  on conflict do nothing
  returning 1
), outcome as (
  select case when decision.reason = 'signup' and not exists (select 1 from recorded) then '${EMAIL_CLAIMED_REASON}' else decision.reason end as reason from decision
)
insert into credit_ledger (user_id, kind, amount, reason, network_hash)
select $1::text, 'grant', case when outcome.reason = 'signup' then $2::int else 0 end, outcome.reason, $3::text
from outcome
on conflict do nothing
returning amount, reason`,
  signupSkipped: `select reason from credit_ledger where user_id = $1 and kind = 'grant' and reason in (${SKIP_REASONS.map((r) => `'${r}'`).join(", ")}) limit 1`,
  // Before an account is deleted: remember that its address had the sign-up grant, for accounts
  // granted before signup_grant existed (their address isn't in it yet).
  rememberGrant: `insert into signup_grant (email_hash, network_hash)
select $2::text, network_hash from credit_ledger where user_id = $1::text and kind = 'grant' and reason = 'signup'
on conflict do nothing`,

  // Concurrency: a hold runs as one transaction of two statements, `lockUser` then `hold`.
  // Without the lock, two requests at READ COMMITTED could both read balance 1 and both insert a
  // -1 hold (a double spend), because neither sees the other's uncommitted row. The transaction-
  // scoped advisory lock, keyed by the user (namespace 7204, apart from the spend ledger's 7203),
  // makes a second request wait until the first commits; its `hold` statement then takes a fresh
  // snapshot, sees the first hold, and refuses if the balance no longer covers the price. The lock
  // is per user, so different users never wait on each other, and it is released at commit or
  // rollback, so a crash can't leave it held. The balance check and the insert are one statement.
  lockUser: `select pg_advisory_xact_lock(7204, hashtext($1::text))`,
  hold: `with bal as (
  select coalesce(sum(amount), 0)::int as balance from credit_ledger where user_id = $1::text
), ins as (
  insert into credit_ledger (user_id, kind, amount, reason, ref)
  select $1::text, 'hold', -$2::int, $3::text, $4::text from bal where bal.balance >= $2::int
  returning id
)
select (select id from ins) as id, bal.balance from bal`,

  // Closing a hold copies its user and reason. credit_ledger_close_once allows one close per hold,
  // so a retried or late settle/refund is a no-op instead of a second payout.
  settle: `insert into credit_ledger (user_id, kind, amount, reason, ref)
select user_id, 'settle', 0, reason, ref from credit_ledger where kind = 'hold' and ref = $1
on conflict do nothing
returning id`,
  refund: `insert into credit_ledger (user_id, kind, amount, reason, ref)
select user_id, 'refund', -amount, reason, ref from credit_ledger where kind = 'hold' and ref = $1
on conflict do nothing
returning id`,

  // The daily sweep (/api/cron/sweep): refund every hold still open after 15 minutes, because the
  // function that took it died before settling or refunding. Same row as `refund`, so
  // credit_ledger_close_once makes it a no-op for a hold that closes at the same moment.
  // Agent runs (ref agent:...) are excluded: a run can legitimately wait days for an approval while
  // its hold stays reserved. Abandoned runs are expired by the same cron (expireRun in
  // src/lib/harness/runner.ts), which settles their hold to what they used.
  sweepHolds: `insert into credit_ledger (user_id, kind, amount, reason, ref)
select h.user_id, 'refund', -h.amount, h.reason, h.ref from credit_ledger h
where h.kind = 'hold' and h.created_at < now() - interval '15 minutes'
  and (h.ref is null or h.ref not like 'agent:%')
  and not exists (select 1 from credit_ledger c where c.ref = h.ref and c.kind in ('settle', 'refund'))
on conflict do nothing
returning id`,
} as const;

// ---- Database access ----

// Same as ./db: the app runs as app_runtime (select + insert on the ledger only).
function sql() {
  const url = appDatabaseUrl();
  if (!url) throw new Error("DATABASE_URL is not set");
  return neon(url);
}

export async function balance(userId: string): Promise<number> {
  const rows = await sql().query(SQL.balance, [userId]);
  return Number(rows[0]?.balance ?? 0);
}

export type Grant = "granted" | "skipped" | "already";

// `network` is the hashed network identifier (hashIp in ./db), or null when the request IP is unknown.
// An address that can't be normalised is treated like a disposable one: no grant.
export async function grantSignup(userId: string, email: string, network: string | null): Promise<Grant> {
  const normalised = normaliseEmail(email);
  const disposable = !normalised || isDisposableEmail(normalised);
  const hash = emailHash(normalised ?? `invalid:${userId}`);
  const db = sql();
  const [, , rows] = await db.transaction([
    db.query(SQL.lockNetwork, [network]),
    db.query(SQL.lockEmail, [hash]),
    db.query(SQL.grantSignup, [userId, SIGNUP_CREDITS, network, hash, disposable]),
  ]);
  if (!rows.length) return "already";
  return Number(rows[0].amount) > 0 ? "granted" : "skipped";
}

// Why this account got no sign-up credits, or null if it did (or the row is missing).
export async function signupSkipReason(userId: string): Promise<SkipReason | null> {
  const rows = await sql().query(SQL.signupSkipped, [userId]);
  const reason = rows[0]?.reason;
  return (SKIP_REASONS as readonly string[]).includes(reason) ? (reason as SkipReason) : null;
}

export async function signupSkipped(userId: string): Promise<boolean> {
  return (await signupSkipReason(userId)) !== null;
}

// Called just before an account is deleted, so the address can't claim the sign-up grant again.
export async function rememberSignupGrant(userId: string, email: string): Promise<void> {
  const normalised = normaliseEmail(email);
  if (normalised) await sql().query(SQL.rememberGrant, [userId, emailHash(normalised)]);
}

// Refunds holds left open by a function that died (the daily sweep). Returns how many.
export async function sweepStaleHolds(): Promise<number> {
  const rows = await sql().query(SQL.sweepHolds);
  return rows.length;
}

export type Hold = { ok: true; ref: string } | { ok: false; balance: number };

export async function hold(userId: string, amount: number, reason: string, ref: string = randomUUID()): Promise<Hold> {
  if (!Number.isInteger(amount) || amount <= 0) throw new Error(`A hold must be a positive whole number of credits, got ${amount}`);
  const db = sql();
  const [, rows] = await db.transaction([db.query(SQL.lockUser, [userId]), db.query(SQL.hold, [userId, amount, reason.slice(0, 200), ref])]);
  const row = rows[0];
  return row?.id ? { ok: true, ref } : { ok: false, balance: Number(row?.balance ?? 0) };
}

export async function settle(holdRef: string): Promise<void> {
  await sql().query(SQL.settle, [holdRef]);
}

export async function refund(holdRef: string): Promise<void> {
  await sql().query(SQL.refund, [holdRef]);
}

// ---- What routes call: charge before the AI call, then confirm or release ----

export type Charge = { kind: "credits"; ref: string };
export type ChargeResult = { ok: true; charge: Charge } | { ok: false; status: 402; error: string };

export async function charge(userId: string, action: CreditAction, reason: string): Promise<ChargeResult> {
  const h = await hold(userId, priceOf(action), `${action}: ${reason}`);
  if (h.ok) return { ok: true, charge: { kind: "credits", ref: h.ref } };
  // Never had the sign-up credits (network or address already claimed them, or a temporary
  // address): say so plainly.
  const skipped = h.balance <= 0 ? await signupSkipReason(userId).catch(() => null) : null;
  return { ok: false, status: 402, error: skipped ? SKIP_MESSAGES[skipped] : outOfCreditsMessage(action, h.balance) };
}

// The action succeeded: the hold becomes the final charge.
export async function confirmCharge(c: Charge): Promise<void> {
  await settle(c.ref);
}

// The action failed or was refused further down: give the credits back. Never throws, since it
// runs on error paths.
export async function releaseCharge(c: Charge): Promise<void> {
  try {
    await refund(c.ref);
  } catch (e) {
    console.error("credit refund failed", { charge: c, error: e instanceof Error ? e.message : e });
  }
}
