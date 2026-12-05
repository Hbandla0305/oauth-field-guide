import { NextRequest } from "next/server";
import { advance, runView } from "@/lib/harness/runner";
import { crossSiteRefusal } from "@/lib/request-guard";
import { afterParam, agentUser, errorResponse, json, runnerDeps, store, userByok, validId } from "../../../shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// One model step plus its tool calls. The runner stops starting new work at its own step deadline
// (HARNESS.stepDeadlineMs, 240 s), well inside this limit, so bookkeeping always completes.
export const maxDuration = 300;

type Params = { params: Promise<{ id: string }> };

// Runs at most one model step (and the tool calls it asks for, except gated ones) and returns the
// run with the events written since the call started (or since `?after=<seq>` when given). If
// another advance holds the run, nothing runs and `busy: true` comes back with the current view.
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
    // Keys are read per request and never stored. A bring-your-own-key run needs them; a credits
    // run always uses our routes.
    const byok = run.payer === "byok" ? await userByok(user.userId) : null;
    const { busy } = await advance(runnerDeps(s, user.userId, run.payer, byok), id, user.userId);
    return json({ ...(await runView(s, id, user.userId, after)), busy });
  } catch (e) {
    return errorResponse(e, "advance");
  }
}
