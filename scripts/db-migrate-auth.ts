// Creates the Better Auth tables (migrations/0001_better_auth.sql). Usage: npm run db:migrate-auth
// Run with the OWNER connection (DATABASE_URL), not app_runtime: it creates tables and grants.
import { Pool } from "@neondatabase/serverless";
import { readFileSync } from "node:fs";
import { join } from "node:path";

async function main() {
  if (!process.env.DATABASE_URL) throw new Error("Set DATABASE_URL (e.g. in .env.local) first");
  const migration = readFileSync(join(process.cwd(), "migrations", "0001_better_auth.sql"), "utf8");
  // A Pool (not the HTTP driver) so the whole file runs as one multi-statement transaction.
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    await pool.query(migration);
    const { rows } = await pool.query(`select count(*)::int as n from "user"`);
    console.log(`Auth tables ready. Users so far: ${rows[0].n}`);
  } finally {
    await pool.end();
  }
}
main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
