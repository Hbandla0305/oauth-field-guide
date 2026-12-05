-- Agent harness (docs/AGENT_HARNESS.md, docs/PLAN-v2.md E2): durable agent runs, their event log,
-- approvals and artifacts. The SQL the app runs against these tables is in src/lib/harness/store.ts.
-- Apply with: npm run db:migrate-auth (owner connection). Safe to re-run, and safe on a live
-- database: only new tables, indexes, a trigger function and grants; nothing existing is altered.
-- Run it BEFORE deploying the code that uses it (the /api/agent routes need these tables).
begin;

-- One row per run. `model_state` is the conversation in the harness's neutral format (no keys or
-- secrets; tool results are redacted before they enter it). `used` is the budget spent so far.
-- `credit_hold_id` is the credit_ledger ref of the hold taken at creation ('agent:<id>'), null on
-- the user's own key. `settled_credits` is set once, when a finished run's credits were settled.
create table if not exists agent_run (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references "user" ("id") on delete cascade,
  slug text check (slug is null or length(slug) <= 80),
  task text not null check (length(task) between 1 and 2000),
  status text not null check (status in ('queued', 'running', 'waiting_approval', 'waiting_external', 'done', 'failed', 'cancelled', 'out_of_budget')),
  budget jsonb not null,
  used jsonb not null default '{}'::jsonb,
  payer text not null check (payer in ('credits', 'byok')),
  credit_hold_id text,
  model_state jsonb not null default '{}'::jsonb,
  cancel_requested_at timestamptz,
  settled_credits integer check (settled_credits is null or settled_credits >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  finished_at timestamptz
);
create index if not exists agent_run_user_created_idx on agent_run (user_id, created_at desc);
-- The daily cron (E3) wakes waiting runs; keep that scan off the big table.
create index if not exists agent_run_waiting_idx on agent_run (status, updated_at) where status in ('running', 'waiting_approval', 'waiting_external');

-- Append-only event log. seq is 1, 2, 3... per run (the app assigns max + 1 under the run's lock;
-- the unique index makes a lost race an error instead of a duplicate).
create table if not exists agent_event (
  id bigserial primary key,
  run_id uuid not null references agent_run (id) on delete cascade,
  seq integer not null check (seq >= 1),
  at timestamptz not null default now(),
  event jsonb not null
);
create unique index if not exists agent_event_run_seq on agent_event (run_id, seq);

-- One row per gated tool call (act or irreversible tools, and questions to the user). The stored
-- input is what runs; the owner's edited input, validated again, is kept in decided_input.
create table if not exists agent_approval (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references agent_run (id) on delete cascade,
  tool text not null check (length(tool) <= 48),
  input jsonb not null,
  preview jsonb not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  decided_by text,
  decided_at timestamptz,
  decided_input jsonb,
  created_at timestamptz not null default now()
);
create index if not exists agent_approval_run_idx on agent_approval (run_id, created_at);

create table if not exists agent_artifact (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references agent_run (id) on delete cascade,
  kind text not null check (length(kind) <= 40),
  title text not null check (length(title) <= 200),
  body text not null,
  mime text not null default 'text/markdown',
  created_at timestamptz not null default now()
);
create index if not exists agent_artifact_run_idx on agent_artifact (run_id, created_at);

-- The event log is append-only for everyone, like the credit ledger (0006): UPDATE is always
-- refused, and DELETE only goes through once the run itself is gone (deleting a run, or the
-- account, cascades to its events; the run row is already deleted when the cascade reaches them).
create or replace function agent_event_append_only() returns trigger
language plpgsql as $$
begin
  if tg_op = 'UPDATE' then
    raise exception 'agent_event is append-only' using errcode = '42501';
  end if;
  if exists (select 1 from public.agent_run where id = old.run_id) then
    raise exception 'agent_event rows are deleted only with their run' using errcode = '42501';
  end if;
  return old;
end
$$;
drop trigger if exists agent_event_append_only on agent_event;
create trigger agent_event_append_only before update or delete on agent_event
  for each row execute function agent_event_append_only();

-- Least-privilege runtime role (scripts/create-runtime-role.ts), if this database has it. Read and
-- insert everywhere; updates only on the columns the runner changes (status and bookkeeping, never
-- the owner, task, payer, budget or hold); no deletes (runs go with their account).
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'app_runtime') then
    grant select, insert on public.agent_run, public.agent_event, public.agent_approval, public.agent_artifact to app_runtime;
    grant usage, select on sequence public.agent_event_id_seq to app_runtime;
    grant update (status, used, model_state, cancel_requested_at, settled_credits, updated_at, finished_at) on public.agent_run to app_runtime;
    grant update (status, decided_by, decided_at, decided_input) on public.agent_approval to app_runtime;
  end if;
end
$$;

commit;
