import { NextRequest } from "next/server";
import { advance, runView } from "@/lib/harness/runner";
import { TERMINAL } from "@/lib/harness/types";
import { afterParam, agentUser, errorResponse, json, runnerDeps, store, validId } from "../../shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

// The run, its events after `?after=<seq>`, pending approvals and artifacts. Owner only; another
// user's run is 404.
export async function GET(req: NextRequest, { params }: Params) {
  const { id } = await params;
  const user = await agentUser(`/agent/runs/${validId(id) ? id : ""}`);
  if ("response" in user) return user.response;
  if (!validId(id)) return json({ error: "Run not found." }, 404);
  try {
    const s = store();
    const run = await s.getRun(id);
    if (!run || run.userId !== user.userId) return json({ error: "Run not found." }, 404);
    // A finished run whose credit settlement failed earlier is settled now (idempotent; no model needed).
    if (TERMINAL.has(run.status) && run.settledCredits === null) await advance(runnerDeps(s, user.userId, run.payer, null), id, user.userId).catch(() => {});
    return json(await runView(s, id, user.userId, afterParam(req.url) ?? 0));
  } catch (e) {
    return errorResponse(e, "view");
  }
}
