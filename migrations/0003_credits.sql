-- Credits (docs/PLAN-v2.md, P2). An append-only ledger: a balance is the sum of a user's rows, and
-- rows are never updated or deleted by the app. Spending is hold (negative, at the start of an AI
-- action) then settle (0, the hold was the price) or refund (gives the hold back on failure).
-- The SQL the app runs against these tables is in src/lib/credits.ts (print it: npx tsx scripts/credits-sim.ts).
-- Apply with: npm run db:migrate-auth (owner connection). Safe to re-run.
begin;

create table if not exists credit_ledger (
  id text primary key default gen_random_uuid()::text,
  user_id text not null references "user" ("id") on delete cascade,
  kind text not null check (kind in ('grant', 'hold', 'settle', 'refund', 'purchase', 'adjust')),
  amount integer not null, -- positive adds credits, negative spends them
  reason text not null,
  ref text, -- ties a hold to its settle or refund (one id per AI action); a purchase id later
  created_at timestamptz not null default now()
);
create index if not exists credit_ledger_user_idx on credit_ledger (user_id);

-- The sign-up grant happens once per account, however many times the hook fires.
create unique index if not exists credit_ledger_signup_once on credit_ledger (user_id) where kind = 'grant' and reason = 'signup';
-- One hold per action, and each hold is closed at most once: settled or refunded, never both
-- (so a retried refund can't pay out twice).
create unique index if not exists credit_ledger_hold_once on credit_ledger (ref) where kind = 'hold';
create unique index if not exists credit_ledger_close_once on credit_ledger (ref) where kind in ('settle', 'refund');

-- Free guide questions: one counter row per user per UTC day. Not money, so not in the ledger.
create table if not exists credit_daily_questions (
  user_id text not null references "user" ("id") on delete cascade,
  day date not null,
  used integer not null default 0 check (used >= 0),
  primary key (user_id, day)
);

-- Least-privilege runtime role (scripts/create-runtime-role.ts), if this database has it. The ledger
-- is append-only for the app: read and insert, no update or delete. The question counter is
-- incremented and decremented in place.
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'app_runtime') then
    grant select, insert on public.credit_ledger to app_runtime;
    grant select, insert, update on public.credit_daily_questions to app_runtime;
  end if;
end
$$;

commit;
