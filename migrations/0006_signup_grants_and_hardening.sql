-- Accounts and credits hardening. Apply with: npm run db:migrate-auth (owner connection). Safe to
-- re-run, and safe on a live database: new tables, a defaulted column (no table rewrite), a trigger,
-- grants, and dropping one table the app no longer reads or writes. Run it BEFORE deploying the code
-- that uses it (sign-up grants need signup_grant; until it exists new accounts get no credits).
begin;

-- 1. Sign-up grants that outlive the account. credit_ledger rows go with a deleted account, so the
-- ledger alone forgot who had claimed the free credits: delete and sign up again, get 5 more. This
-- table is deliberately NOT linked to "user": it keeps only an HMAC-SHA256 of the normalised email
-- (lowercase; Gmail dots and +tags removed) and the hashed network identifier, never the address or
-- IP. One grant per email forever, and one per network per day (src/lib/credits.ts, SQL.grantSignup).
create table if not exists signup_grant (
  email_hash text primary key,
  network_hash text,
  granted_at timestamptz not null default now()
);
create index if not exists signup_grant_network_idx on signup_grant (network_hash, granted_at) where network_hash is not null;

-- 2. The ledger is append-only for everyone, not just by grants. UPDATE is always refused. DELETE is
-- refused while the row's account still exists, so the only way ledger rows go is with their account
-- (self-serve deletion cascades: deleting an account deletes its data, which we keep for privacy).
-- The cascade deletes ledger rows after the user row is gone, so the check below lets them through.
-- To correct a balance, insert an 'adjust' row. An owner who truly must edit history can
-- `alter table credit_ledger disable trigger credit_ledger_append_only` in a reviewed session.
create or replace function credit_ledger_append_only() returns trigger
language plpgsql as $$
begin
  if tg_op = 'UPDATE' then
    raise exception 'credit_ledger is append-only: insert an adjust row instead of updating' using errcode = '42501';
  end if;
  if exists (select 1 from public."user" where id = old.user_id) then
    raise exception 'credit_ledger rows are deleted only with their account' using errcode = '42501';
  end if;
  return old;
end
$$;
drop trigger if exists credit_ledger_append_only on credit_ledger;
create trigger credit_ledger_append_only before update or delete on credit_ledger
  for each row execute function credit_ledger_append_only();

-- 3. The old free-questions counter. Nothing reads or writes it since credits replaced it.
drop table if exists credit_daily_questions;

-- 4. Per-recipient limit on sign-in code emails (3 an hour, 8 a day), on top of Better Auth's per-IP
-- limit. HMAC of the normalised email only. The app prunes rows older than 2 days as it writes.
create table if not exists otp_send (
  email_hash text not null,
  sent_at timestamptz not null default now()
);
create index if not exists otp_send_email_idx on otp_send (email_hash, sent_at);
create index if not exists otp_send_sent_idx on otp_send (sent_at);

-- 8. Key vault key rotation: which KEY_VAULT_KEY version sealed each row (src/lib/key-vault.ts).
-- A constant default is a metadata-only change; existing rows read as version 1.
alter table user_api_key add column if not exists key_version integer not null default 1;

-- 9. Per-user request limits for the cheap signed-in endpoints (/api/credits, /api/waitlist).
create table if not exists user_request (
  user_id text not null references "user" ("id") on delete cascade,
  action text not null check (length(action) <= 40),
  created_at timestamptz not null default now()
);
create index if not exists user_request_user_idx on user_request (user_id, action, created_at);

-- Least-privilege runtime role (scripts/create-runtime-role.ts), if this database has it.
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'app_runtime') then
    grant select, insert on public.signup_grant to app_runtime;
    grant select, insert, delete on public.otp_send to app_runtime;
    grant select, insert, delete on public.user_request to app_runtime;
    -- Generated guides are never edited by the app (review scripts run as the owner).
    revoke update on public.guides from app_runtime;
  end if;
end
$$;

commit;
