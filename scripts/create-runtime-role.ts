// Creates a least-privilege Postgres role for the running app (security review M5). The app then
// connects as this role instead of the database owner: it can read and write the two tables it
// uses, and nothing else (no DDL, no other schemas; DELETE only where a table needs it).
//
// Run once with the OWNER connection: npm run create-runtime-role
// It prints the new connection string to a local file (gitignored) for you to paste into Vercel's
// DATABASE_URL (Production). It never prints the password to the terminal.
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
    "grant select, insert, update on public.guides, public.runs to app_runtime",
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
       if to_regclass('public.credit_daily_questions') is not null then
         grant select, insert, update on public.credit_daily_questions to app_runtime;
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
     end $$`,
    "revoke create on schema public from public",
  ]) {
    await sql.query(stmt);
  }
  const url = new URL(ownerUrl);
  url.username = "app_runtime";
  url.password = password;
  writeFileSync(".env.runtime-role.local", `DATABASE_URL=${url.toString()}\n`);
  console.log("Created app_runtime. Its connection string is in .env.runtime-role.local (gitignored).");
  console.log("Next: add it in Vercel as APP_DATABASE_URL (Production), then redeploy.");
}
main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
