-- Waitlist for paid options that have no checkout yet (the Project pass and the credit packs on
-- /pricing). One row per user per plan; joining again is a no-op (unique constraint, the app inserts
-- with "on conflict do nothing"). Plan ids are validated in the app against src/app/pricing/config.ts.
-- Deleting an account cascades to its waitlist rows.
-- Apply with: npm run db:migrate-auth (owner connection). Safe to re-run.
begin;

create table if not exists waitlist (
  id text primary key default gen_random_uuid()::text,
  user_id text not null references "user" ("id") on delete cascade,
  plan text not null check (length(plan) between 1 and 40),
  created_at timestamptz not null default now(),
  unique (user_id, plan)
);

-- Least-privilege runtime role (scripts/create-runtime-role.ts), if this database has it.
-- Select and insert only: the app never edits or removes a sign-up (account deletion cascades
-- as the table owner).
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'app_runtime') then
    grant select, insert on public.waitlist to app_runtime;
  end if;
end
$$;

commit;
