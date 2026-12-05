import { redactDeep } from "@/lib/harness/redact";
import { agentUser, errorResponse, json, store, validId } from "../../../../shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string; artifactId: string }> };

// One artifact with its body. Owner only.
export async function GET(_req: Request, { params }: Params) {
  const { id, artifactId } = await params;
  const user = await agentUser(`/agent/runs/${validId(id) ? id : ""}`);
  if ("response" in user) return user.response;
  if (!validId(id) || !validId(artifactId)) return json({ error: "Not found." }, 404);
  try {
    const s = store();
    const run = await s.getRun(id);
    if (!run || run.userId !== user.userId) return json({ error: "Not found." }, 404);
    const artifact = await s.getArtifact(id, artifactId);
    if (!artifact) return json({ error: "Not found." }, 404);
    return json({ artifact: redactDeep({ id: artifact.id, kind: artifact.kind, title: artifact.title, body: artifact.body, mime: artifact.mime, createdAt: artifact.createdAt }) });
  } catch (e) {
    return errorResponse(e, "artifact");
  }
}
