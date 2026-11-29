// Non-streaming "answer from this guide" for integrations (Slack, MCP). Same prompt, context and
// spend ledger as the in-page chat.
import { client, groqSafe, withFallback } from "./ai";
import { LIMITS, costOf, generationEnabled } from "./agent/config";
import { CHAT_INSTRUCTIONS } from "./agent/prompts";
import { reserveChat, settleRun } from "./db";
import { guideContext } from "./guide-text";
import { contextMessage } from "./chat-safety";
import type { Guide } from "./guide-schema";

export async function answerFromGuide(guide: Guide, question: string, ipHash: string): Promise<{ ok: true; text: string } | { ok: false; error: string }> {
  if (!generationEnabled()) return { ok: false, error: "Answers are turned off right now. The guide link still works." };
  const q = question.trim().slice(0, LIMITS.chat.maxQuestionLength);
  const reservation = await reserveChat(ipHash, `${guide.app.slug}: ${q.slice(0, 200)}`);
  if (!reservation.ok) return { ok: false, error: "The question limit has been reached for now. Open the guide instead." };
  let usd = 0;
  try {
    const signal = AbortSignal.timeout(45_000);
    // A quick answer: Groq first, OpenAI if Groq fails.
    const { result: res, route } = await withFallback(
      "answer",
      (r) =>
        client(r.provider).responses.create(
          {
            model: r.model,
            // The guide is data in a user-role message, never part of the instructions.
            instructions: CHAT_INSTRUCTIONS,
            input: [contextMessage(guideContext(guide), null), { role: "user", content: q }],
            reasoning: { effort: "minimal" },
            max_output_tokens: LIMITS.chat.maxOutputTokens,
            store: false,
            ...groqSafe(r, "minimal"),
          },
          { signal },
        ),
      { signal, ok: (x) => Boolean(x.output_text?.trim()), label: "answer" },
    );
    usd = costOf(route.model, res.usage);
    await settleRun(reservation.runId, usd, "answered", guide.app.slug).catch((e) => console.error("answer settle failed", e instanceof Error ? e.message : e));
    return { ok: true, text: res.output_text.replace(/\s*—\s*/g, ", ") };
  } catch (err) {
    console.error("answer failed", err instanceof Error ? err.message : err);
    // Only a timeout can hide spend we never saw; otherwise charge what was used.
    await settleRun(reservation.runId, err instanceof Error && err.name === "AbortError" ? Math.max(usd, LIMITS.chat.reservePerMessageUsd) : Math.max(usd, 0.001), "failed", guide.app.slug).catch(() => {});
    return { ok: false, error: "That answer failed. Try again in a minute, or open the guide." };
  }
}
