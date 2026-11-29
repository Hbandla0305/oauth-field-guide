// Applies every migrations/*.sql in name order (each file is idempotent). Usage: npm run db:migrate-auth
// Run with the OWNER connection (DATABASE_URL), not app_runtime: it creates tables and grants.
import { Pool } from "@neondatabase/serverless";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

async function main() {
  if (!process.env.DATABASE_URL) throw new Error("Set DATABASE_URL (e.g. in .env.local) first");
  const dir = join(process.cwd(), "migrations");
  const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
  // A Pool (not the HTTP driver) so each file runs as one multi-statement transaction.
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    for (const f of files) {
      await pool.query(readFileSync(join(dir, f), "utf8"));
      console.log(`Applied ${f}`);
    }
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
