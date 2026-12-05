// Creates a least-privilege Postgres role for the running app (security review M5). The app then
// connects as this role instead of the database owner: it can read and write the tables it uses,
// and nothing else (no DDL, no other schemas; UPDATE and DELETE only where a table needs them).
//
// Run once with the OWNER connection (DATABASE_URL): npm run create-runtime-role
// It writes the new connection string, as APP_DATABASE_URL, to a local file (gitignored) for you to
// paste into Vercel's APP_DATABASE_URL (Production). Leave DATABASE_URL as the owner connection for
// migrations and scripts. It never prints the password to the terminal. Keep the grants here in step
// with migrations/*.sql, since this script revokes everything first.
import { neon } from "@neondatabase/serverless";
import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";

async function main() {
  const ownerUrl = process.env.DATABASE_URL;
  if (!ownerUrl) throw new Error("Set DATABASE_URL to the owner connection string");
  const sql = neon(ownerUrl);
  const password = randomBytes(24).toString("base64url");
  const exists = await sql`select 1 from pg_roles where rolname = 'app_runtime'`;
  // Identifiers and passwords can't be bind parameters in DDL; the password is generated here, not user input.
  await sql.query(exists.length ? `alter role app_runtime with login password '${password}'` : `create role app_runtime login password '${password}' connection limit 20`);
  for (const stmt of [
    "alter role app_runtime set statement_timeout = '20s'",
    "alter role app_runtime set idle_in_transaction_session_timeout = '10s'",
    "revoke all on schema public from app_runtime",
    "grant usage on schema public to app_runtime",
    "revoke all on all tables in schema public from app_runtime",
    // Guides are only ever read and inserted by the app (review scripts run as the owner). Runs are
    // settled in place, and marked failed by the daily sweep (/api/cron/sweep).
    "grant select, insert on public.guides to app_runtime",
    "grant select, insert, update on public.runs to app_runtime",
    // Better Auth tables (migrations/0001_better_auth.sql), once they exist. Kept in step with the
    // grants in that file so re-running this script doesn't sign everyone out.
    `do $$ begin
       if to_regclass('public."user"') is not null then
         grant select, insert, update on public."user" to app_runtime;
         grant select, insert, update, delete on public."session", public."account", public."verification" to app_runtime;
       end if;
       if to_regclass('public."rateLimit"') is not null then
         grant select, insert, update, delete on public."rateLimit" to app_runtime;
       end if;
       -- Credits (migrations/0003_credits.sql): the ledger is append-only, so no update or delete.
       if to_regclass('public.credit_ledger') is not null then
         grant select, insert on public.credit_ledger to app_runtime;
       end if;
       -- Saved API keys and self-serve account deletion (migrations/0004_api_keys.sql). Deleting a
       -- user cascades to their sessions, accounts, ledger rows and keys.
       if to_regclass('public.user_api_key') is not null then
         grant select, insert, update, delete on public.user_api_key to app_runtime;
         grant delete on public."user" to app_runtime;
       end if;
       if to_regclass('public.user_api_key_attempt') is not null then
         grant select, insert, delete on public.user_api_key_attempt to app_runtime;
       end if;
       -- Waitlist sign-ups (migrations/0005_waitlist.sql): join and read back only.
       if to_regclass('public.waitlist') is not null then
         grant select, insert on public.waitlist to app_runtime;
       end if;
       -- Hardening (migrations/0006_signup_grants_and_hardening.sql): sign-up grants that outlive
       -- the account (insert only), the per-address code email limit and per-user request limits
       -- (pruned by the app, so delete too).
       if to_regclass('public.signup_grant') is not null then
         grant select, insert on public.signup_grant to app_runtime;
       end if;
       if to_regclass('public.otp_send') is not null then
         grant select, insert, delete on public.otp_send to app_runtime;
       end if;
       if to_regclass('public.user_request') is not null then
         grant select, insert, delete on public.user_request to app_runtime;
       end if;
       -- Agent harness (migrations/0008_agent_harness.sql): read and insert; updates only on the
       -- columns the runner changes; no deletes (runs go with their account).
       if to_regclass('public.agent_run') is not null then
         grant select, insert on public.agent_run, public.agent_event, public.agent_approval, public.agent_artifact to app_runtime;
         grant usage, select on sequence public.agent_event_id_seq to app_runtime;
         grant update (status, used, model_state, cancel_requested_at, settled_credits, updated_at, finished_at) on public.agent_run to app_runtime;
         grant update (status, decided_by, decided_at, decided_input) on public.agent_approval to app_runtime;
       end if;
     end $$`,
    "revoke create on schema public from public",
  ]) {
    await sql.query(stmt);
  }
  const url = new URL(ownerUrl);
  url.username = "app_runtime";
  url.password = password;
  writeFileSync(".env.runtime-role.local", `APP_DATABASE_URL=${url.toString()}\n`, { mode: 0o600 });
  console.log("Created app_runtime. Its connection string is in .env.runtime-role.local (gitignored).");
  console.log("Next: add it in Vercel as APP_DATABASE_URL (Production), then redeploy.");
}
main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
