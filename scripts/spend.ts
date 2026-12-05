// Prints the spend ledger: every run, what it cost, who paid, and the house spend over the last
// 30 days against the cap in force (LIMITS.monthlyBudgetUsd, house-paid runs only).
import { neon } from "@neondatabase/serverless";
import { LIMITS } from "../src/lib/agent/config";

async function main() {
  const sql = neon(process.env.DATABASE_URL!);
  const runs = await sql`select created_at, kind, input, status, reserved_usd, actual_usd, coalesce(progress->>'payer', 'house') as payer from runs order by created_at`;
  for (const r of runs) console.log(new Date(r.created_at).toISOString().slice(0, 16), String(r.kind ?? "").padEnd(8), r.status.padEnd(9), String(r.payer).padEnd(7), `$${Number(r.actual_usd ?? r.reserved_usd).toFixed(4)}`, r.input);
  const cutoff = Date.now() - 30 * 24 * 3600 * 1000;
  const house = runs.filter((r) => r.payer === "house" && new Date(r.created_at).getTime() > cutoff).reduce((s, r) => s + Number(r.actual_usd ?? r.reserved_usd), 0);
  const all = runs.reduce((s, r) => s + Number(r.actual_usd ?? r.reserved_usd), 0);
  console.log(`\nHouse spend, last 30 days: $${house.toFixed(4)} of $${LIMITS.monthlyBudgetUsd} cap. All time, every payer: $${all.toFixed(4)} (${runs.length} runs)`);
}
main();
