-- Rate-limit counters for Better Auth (rateLimit.storage = "database"), so limits hold across
-- serverless instances. One row per client key and endpoint; Better Auth deletes expired rows.
-- Apply with: npm run db:migrate-auth (owner connection). Safe to re-run.
begin;

create table if not exists "rateLimit" (
  "id" text primary key,
  "key" text not null unique,
  "count" integer not null,
  "lastRequest" bigint not null
);

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'app_runtime') then
    grant select, insert, update, delete on public."rateLimit" to app_runtime;
  end if;
end
$$;

commit;
