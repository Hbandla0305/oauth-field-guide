import { NextRequest } from "next/server";
import { z } from "zod";
import { approve, runView } from "@/lib/harness/runner";
import { crossSiteRefusal } from "@/lib/request-guard";
import { afterParam, agentUser, errorResponse, json, runnerDeps, store, userByok, validId } from "../../../../shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// An approved tool runs once here, under its own timeout (HARNESS.toolTimeoutMs).
export const maxDuration = 120;

type Params = { params: Promise<{ id: string; approvalId: string }> };

const Body = z
  .object({
    decision: z.enum(["approve", "reject"]),
    // Edited input for an action (validated again with the tool's schema), or { answer } for a question.
    input: z.record(z.string(), z.unknown()).optional(),
  })
  .strict();

// The owner's decision on a pending approval: { decision: "approve" | "reject", input? }. Only from
// the signed-in owner's own pages (Origin checked). Returns the run with the new events.
export async function POST(req: NextRequest, { params }: Params) {
  const refused = crossSiteRefusal(req);
  if (refused) return refused;
  const { id, approvalId } = await params;
  const user = await agentUser(`/agent/runs/${validId(id) ? id : ""}`);
  if ("response" in user) return user.response;
  if (!validId(id) || !validId(approvalId)) return json({ error: "Not found." }, 404);
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "Choose approve or reject." }, 400);
  if (JSON.stringify(parsed.data.input ?? {}).length > 20_000) return json({ error: "That input is too long." }, 400);
  try {
    const s = store();
    const run = await s.getRun(id);
    if (!run || run.userId !== user.userId) return json({ error: "Run not found." }, 404);
    const after = afterParam(req.url) ?? (await s.lastSeq(id));
    // An approved tool may generate text with the run's model route.
    const byok = run.payer === "byok" ? await userByok(user.userId) : null;
    await approve(runnerDeps(s, user.userId, run.payer, byok), id, approvalId, user.userId, parsed.data.decision, parsed.data.input);
    return json(await runView(s, id, user.userId, after));
  } catch (e) {
    return errorResponse(e, "approval");
  }
}
