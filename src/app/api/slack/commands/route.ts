// Slash command: /oauth-guide <app> [section] | research <app> | help
// Slack needs an answer within 3 seconds: library guides answer immediately, and research runs
// after the response, posting the result back through response_url.
import { NextRequest, after } from "next/server";
import { findPublicGuide } from "@/lib/guides";
import { toSlug } from "@/lib/agent/pipeline";
import { startGeneration } from "@/lib/generation";
import { slackConfigured, verifySlack, respond } from "@/lib/slack";
import { accountsLive } from "@/lib/auth";
import { HELP, SITE, guideMessage, splitSection } from "../shared";

export const runtime = "nodejs";
export const maxDuration = 300;

const ephemeral = (text: string) => Response.json({ response_type: "ephemeral", text });

export async function POST(req: NextRequest) {
  const raw = await req.text();
  // Unsigned callers get the same 401 whether or not Slack is set up here.
  if (!slackConfigured() || !verifySlack(raw, req.headers.get("x-slack-request-timestamp"), req.headers.get("x-slack-signature"))) {
    return new Response("Invalid signature", { status: 401 });
  }
  const form = new URLSearchParams(raw);
  const text = (form.get("text") ?? "").trim();
  const responseUrl = form.get("response_url") ?? "";
  const team = form.get("team_id") ?? "unknown";

  if (!text || /^help$/i.test(text)) return ephemeral(HELP);

  const research = /^research\s+/i.test(text);
  const { app, section } = splitSection(text.replace(/^research\s+/i, ""));

  if (!research) {
    const guide = await findPublicGuide(toSlug(app));
    if (guide) return Response.json({ response_type: "in_channel", ...guideMessage(guide, section) });
  }

  // With accounts on, new research is paid for by a signed-in user, so it starts on the website;
  // a Slack workspace never spends the shared budget on research.
  if (accountsLive()) {
    if (research) {
      const guide = await findPublicGuide(toSlug(app));
      if (guide) return Response.json({ response_type: "in_channel", ...guideMessage(guide, section) });
    }
    return ephemeral(`*${app}* isn't in the library yet. Research runs on the website, signed in: <${SITE}/generate?app=${encodeURIComponent(app)}|research ${app}>`);
  }

  // Not in the library (or explicitly asked): run the live agent, rate-limited per workspace.
  const start = await startGeneration(app, `slack:${team}`);
  if (start.kind === "invalid" || start.kind === "refused") return ephemeral(start.message);
  if (start.kind === "cached") {
    const guide = await findPublicGuide(start.slug);
    return guide ? Response.json({ response_type: "in_channel", ...guideMessage(guide, section) }) : ephemeral("A guide for that app was researched recently and is waiting for review. Try again later.");
  }

  after(async () => {
    let error: string | null = null;
    const { slug } = await start.run((e) => {
      if (e.type === "error") error = e.message;
    });
    // New guides wait for review before Slack shows them; the researcher gets the link.
    const guide = slug ? await findPublicGuide(slug) : null;
    await respond(
      responseUrl,
      guide
        ? { response_type: "in_channel", replace_original: false, ...guideMessage(guide, null) }
        : slug && !error
          ? { response_type: "ephemeral", text: `The ${app} guide is written and waiting for review: ${SITE}/guides/${slug}. Not yet reviewed, so check every link before you use it.` }
          : { response_type: "ephemeral", text: error ?? `Couldn't research ${app}.` },
    );
  });
  return ephemeral(`Researching *${app}*: reading its docs and trying the first setup steps. This takes about 1-3 minutes; I'll post the guide here.`);
}
