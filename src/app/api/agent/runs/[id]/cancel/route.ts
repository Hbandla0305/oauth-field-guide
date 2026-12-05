import { NextRequest } from "next/server";
import { cancel, runView } from "@/lib/harness/runner";
import { crossSiteRefusal } from "@/lib/request-guard";
import { afterParam, agentUser, errorResponse, json, runnerDeps, store, validId } from "../../../shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

// Cancels the run and settles its credits for what it used. If an advance is working on the run
// right now, the cancel is recorded (`cancelling: true`) and that advance stops at its next
// checkpoint; poll GET to see the final status.
export async function POST(req: NextRequest, { params }: Params) {
  const refused = crossSiteRefusal(req);
  if (refused) return refused;
  const { id } = await params;
  const user = await agentUser(`/agent/runs/${validId(id) ? id : ""}`);
  if ("response" in user) return user.response;
  if (!validId(id)) return json({ error: "Run not found." }, 404);
  try {
    const s = store();
    const run = await s.getRun(id);
    if (!run || run.userId !== user.userId) return json({ error: "Run not found." }, 404);
    const after = afterParam(req.url) ?? (await s.lastSeq(id));
    const { cancelling } = await cancel(runnerDeps(s, user.userId, run.payer, null), id, user.userId);
    return json({ ...(await runView(s, id, user.userId, after)), cancelling });
  } catch (e) {
    return errorResponse(e, "cancel");
  }
}
