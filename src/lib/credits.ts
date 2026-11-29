// Credits for signed-in users (docs/PLAN-v2.md, P2), on the tables in migrations/0003_credits.sql.
// Only used once accounts are live (accountsLive() in ./auth: auth set up AND a sign-in method on);
// until then every AI feature runs on the anonymous per-IP limits and global spend ledger in ./db,
// exactly as before.
//
// The ledger is append-only. A balance is the sum of a user's rows. An AI action that costs credits:
//   hold   (-price, at the start; refused if the balance can't cover it)
//   settle (0, the hold already was the price) on success, or
//   refund (+price) on failure.
// Questions about a guide cost no credits: they use a per-day counter instead (10 a day).
//
// The per-IP limits and the dollar spend cap in ./db stay on as a second safety net for our own
// AI bill. Slack and MCP have no signed-in user yet, so they stay on that anonymous budget only.
import { neon } from "@neondatabase/serverless";
import { randomUUID } from "node:crypto";

// ---- Prices and rules (pure, unit-tested in scripts/credits-sim.ts) ----

export const SIGNUP_CREDITS = 5;
export const FREE_QUESTIONS_PER_DAY = 10;

// Price by outcome, in credits.
export const PRICES = {
  question: 0, // free, limited per day
  draft: 1, // draft one document
  pack: 3, // the full review pack
  research: 3, // live research of a new app (/api/generate)
} as const;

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

export function freeQuestionsLeft(usedToday: number): number {
  return Math.max(0, FREE_QUESTIONS_PER_DAY - usedToday);
}

// Same-site path for the sign-in page to send the user back to.
export function signInPath(next: string): string {
  return `/signin?next=${encodeURIComponent(next.startsWith("/") ? next : "/")}`;
}

export function outOfCreditsMessage(action: CreditAction, balance: number): string {
  const what = action === "pack" ? "A review pack" : action === "research" ? "Researching a new app" : "Drafting a document";
  return `You're out of credits. ${what} costs ${creditLabel(priceOf(action))} and you have ${creditLabel(Math.max(0, balance))}.`;
}

// ---- SQL (exported so scripts/credits-sim.ts can print exactly what runs) ----

export const SQL = {
  balance: `select coalesce(sum(amount), 0)::int as balance from credit_ledger where user_id = $1`,

  // Idempotent through the unique partial index credit_ledger_signup_once.
  grantSignup: `insert into credit_ledger (user_id, kind, amount, reason)
values ($1, 'grant', $2, 'signup')
on conflict do nothing
returning id`,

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

  // Free questions: a single upsert that only increments while under the limit. The row lock taken
  // by ON CONFLICT DO UPDATE serialises concurrent requests for the same user and day, and the
  // primary key handles two "first question of the day" inserts racing. No row back = limit reached.
  useQuestion: `insert into credit_daily_questions (user_id, day, used)
values ($1, (now() at time zone 'utc')::date, 1)
on conflict (user_id, day) do update set used = credit_daily_questions.used + 1
where credit_daily_questions.used < $2
returning used, day::text as day`,
  // Gives a question back when the answer failed. Keyed by the day it was taken from, so a failure
  // just after midnight UTC doesn't credit the new day.
  returnQuestion: `update credit_daily_questions set used = used - 1 where user_id = $1 and day = $2::date and used > 0`,
  questionsUsed: `select coalesce((select used from credit_daily_questions where user_id = $1 and day = (now() at time zone 'utc')::date), 0)::int as used`,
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

// True when this call granted the credits, false when the user already had them.
export async function grantSignup(userId: string): Promise<boolean> {
  const rows = await sql().query(SQL.grantSignup, [userId, SIGNUP_CREDITS]);
  return rows.length > 0;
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

export async function questionsUsedToday(userId: string): Promise<number> {
  const rows = await sql().query(SQL.questionsUsed, [userId]);
  return Number(rows[0]?.used ?? 0);
}

// ---- What routes call: charge before the AI call, then confirm or release ----

export type Charge = { kind: "credits"; ref: string } | { kind: "question"; userId: string; day: string };
export type ChargeResult = { ok: true; charge: Charge } | { ok: false; status: 402 | 429; error: string };

export async function charge(userId: string, action: CreditAction, reason: string): Promise<ChargeResult> {
  if (action === "question") {
    const rows = await sql().query(SQL.useQuestion, [userId, FREE_QUESTIONS_PER_DAY]);
    if (!rows.length) return { ok: false, status: 429, error: `You've asked today's ${FREE_QUESTIONS_PER_DAY} free questions. They reset at midnight UTC.` };
    return { ok: true, charge: { kind: "question", userId, day: String(rows[0].day) } };
  }
  const h = await hold(userId, priceOf(action), `${action}: ${reason}`);
  if (!h.ok) return { ok: false, status: 402, error: outOfCreditsMessage(action, h.balance) };
  return { ok: true, charge: { kind: "credits", ref: h.ref } };
}

// The action succeeded: the hold becomes the final charge.
export async function confirmCharge(c: Charge): Promise<void> {
  if (c.kind === "credits") await settle(c.ref);
}

// The action failed or was refused further down: give the credits (or the free question) back.
// Never throws, since it runs on error paths.
export async function releaseCharge(c: Charge): Promise<void> {
  try {
    if (c.kind === "credits") await refund(c.ref);
    else await sql().query(SQL.returnQuestion, [c.userId, c.day]);
  } catch (e) {
    console.error("credit refund failed", { charge: c, error: e instanceof Error ? e.message : e });
  }
}
