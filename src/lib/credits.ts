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
// Sign-up grants 5 credits once per account, and once per network per day: if another account got a
// sign-up grant from the same hashed network identifier in the last 24 hours, the new account gets a
// zero-amount grant row instead (reason 'signup-network-claimed'), so the app can say why.
//
// The per-IP limits and the dollar spend cap in ./db stay on as a second safety net for our own
// AI bill. Slack and MCP have no signed-in user yet, so they stay on that anonymous budget only.
// The old free-questions counter (credit_daily_questions) is no longer used; the table stays.
import { neon } from "@neondatabase/serverless";
import { randomUUID } from "node:crypto";

// ---- Prices and rules (pure, unit-tested in scripts/credits-sim.ts) ----

export const SIGNUP_CREDITS = 5;
export const SIGNUP_SKIPPED_REASON = "signup-network-claimed";
export const NETWORK_CLAIMED_MESSAGE = "Free credits were already claimed from this network today. Add your own API key to keep going.";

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

  // Sign-up runs as one transaction of `lockNetwork` then `grantSignup`. The advisory lock is keyed
  // by the network (namespace 7206), so two sign-ups from one network at once run one after the
  // other and the second sees the first's grant. One statement then decides: an account that already
  // has a sign-up row gets nothing new; otherwise 5 credits, or a zero row when another account got
  // a sign-up grant from this network in the last 24 hours. A null network (unknown IP) is never
  // matched, so it always grants. Unique indexes credit_ledger_signup_once / _skip_once make a
  // repeat a no-op.
  lockNetwork: `select pg_advisory_xact_lock(7206, hashtext(coalesce($1::text, '')))`,
  grantSignup: `with mine as (
  select 1 from credit_ledger where user_id = $1::text and kind = 'grant' and reason in ('signup', '${SIGNUP_SKIPPED_REASON}')
), claimed as (
  select exists (
    select 1 from credit_ledger
    where kind = 'grant' and reason = 'signup' and network_hash = $3::text and user_id <> $1::text and created_at > now() - interval '24 hours'
  ) as yes
)
insert into credit_ledger (user_id, kind, amount, reason, network_hash)
select $1::text, 'grant', case when claimed.yes then 0 else $2::int end, case when claimed.yes then '${SIGNUP_SKIPPED_REASON}' else 'signup' end, $3::text
from claimed where not exists (select 1 from mine)
on conflict do nothing
returning amount`,
  signupSkipped: `select exists (select 1 from credit_ledger where user_id = $1 and kind = 'grant' and reason = '${SIGNUP_SKIPPED_REASON}') as skipped`,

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
} as const;

// ---- Database access ----

// Same as ./db: the app runs as app_runtime (select + insert on the ledger only).
function sql() {
  const url = process.env.APP_DATABASE_URL || process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  return neon(url);
}

export async function balance(userId: string): Promise<number> {
  const rows = await sql().query(SQL.balance, [userId]);
  return Number(rows[0]?.balance ?? 0);
}

export type Grant = "granted" | "skipped" | "already";

// `network` is the hashed network identifier (hashIp in ./db), or null when the request IP is unknown.
export async function grantSignup(userId: string, network: string | null): Promise<Grant> {
  const db = sql();
  const [, rows] = await db.transaction([db.query(SQL.lockNetwork, [network]), db.query(SQL.grantSignup, [userId, SIGNUP_CREDITS, network])]);
  if (!rows.length) return "already";
  return Number(rows[0].amount) > 0 ? "granted" : "skipped";
}

export async function signupSkipped(userId: string): Promise<boolean> {
  const rows = await sql().query(SQL.signupSkipped, [userId]);
  return Boolean(rows[0]?.skipped);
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
  // Never had the sign-up credits because the network already claimed them today: say so plainly.
  const skipped = h.balance <= 0 && (await signupSkipped(userId).catch(() => false));
  return { ok: false, status: 402, error: skipped ? NETWORK_CLAIMED_MESSAGE : outOfCreditsMessage(action, h.balance) };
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
