import { timingSafeEqual } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import { sweepStaleHolds } from "@/lib/credits";
import { appDatabaseUrl } from "@/lib/database-url";
import { expireRun, ModelUnavailable } from "@/lib/harness/runner";
import { settleRunCredits, pgStore } from "@/lib/harness/store";
import { tools } from "@/app/api/agent/shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Daily clean-up (vercel.json cron). A function that dies mid-run (timeout, crash) never settles its
// credit hold or its runs row, so:
//   - credit holds open for more than 15 minutes are refunded (SQL.sweepHolds in src/lib/credits.ts;
//     the one-close-per-hold index makes it safe against a late settle or refund), and
//   - runs still 'running' after 15 minutes are marked failed, at their reserved cost (the spend cap
//     already counted that), with error 'swept'.
// Runs as app_runtime (insert on credit_ledger, update on runs). Vercel sends
// `Authorization: Bearer $CRON_SECRET`; anything else gets 401, and without CRON_SECRET it never runs.

const noStore = { "cache-control": "no-store" };

function authorised(header: string | null): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || !header) return false;
  const a = Buffer.from(header);
  const b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(req: Request) {
  if (!authorised(req.headers.get("authorization"))) return Response.json({ error: "Unauthorized" }, { status: 401, headers: noStore });
  const url = appDatabaseUrl();
  if (!url) return Response.json({ error: "No database" }, { status: 503, headers: noStore });
  try {
    const refunded = await sweepStaleHolds();
    const runs = await neon(url).query(
      `update runs set status = 'failed', actual_usd = coalesce(actual_usd, reserved_usd), error = 'swept'
where status = 'running' and created_at < now() - interval '15 minutes'
returning id`,
    );
    // Agent runs nobody is driving: working runs untouched for a day failed, approvals unanswered for
    // 30 days cancelled. Each settles its credit hold to what it used (the 15-minute hold sweep
    // above skips agent holds on purpose).
    const stale = await neon(url).query(
      `select id, status from agent_run
where (status in ('queued', 'running') and updated_at < now() - interval '1 day')
   or (status in ('waiting_approval', 'waiting_external') and updated_at < now() - interval '30 days')
order by updated_at limit 200`,
    );
    const deps = {
      store: pgStore(),
      tools: tools(),
      model: () => {
        throw new ModelUnavailable("Not used when expiring a run.");
      },
      settle: (run: { userId: string; id: string }, charge: number) => settleRunCredits(run.userId, run.id, charge),
    };
    let expiredRuns = 0;
    for (const r of stale) {
      const waiting = r.status === "waiting_approval" || r.status === "waiting_external";
      const ok = await expireRun(deps, r.id, waiting ? "cancelled" : "failed", waiting ? "No answer for 30 days, so the run was closed. Credits not used came back." : "The run stopped making progress, so it was closed. Credits not used came back.").catch((e) => {
        console.error("expire run failed", r.id, e instanceof Error ? e.message : "unknown error");
        return false;
      });
      if (ok) expiredRuns++;
    }
    console.log("sweep done", { refundedHolds: refunded, failedRuns: runs.length, expiredRuns });
    return Response.json({ refundedHolds: refunded, failedRuns: runs.length, expiredRuns }, { headers: noStore });
  } catch (e) {
    console.error("sweep failed", e instanceof Error ? e.message : "unknown error");
    return Response.json({ error: "Sweep failed" }, { status: 500, headers: noStore });
  }
}
