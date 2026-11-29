// One tiny structured call and one short streamed answer through the Claude adapter, on the key
// in ANTHROPIC_API_KEY. Checks the JSON-schema conversion, streaming and parsing end to end.
// Usage: ANTHROPIC_API_KEY=... npx tsx scripts/claude-smoke.ts   (costs a fraction of a cent)
import { z } from "zod";
import { CLAUDE_MODELS, claudeStructured, claudeText } from "../src/lib/providers/anthropic";
import { Guide } from "../src/lib/guide-schema";
import { zodTextFormat } from "openai/helpers/zod";

const Probe = z.object({ provider: z.string(), ok: z.boolean(), note: z.string().nullable() });

async function main() {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new Error("Set ANTHROPIC_API_KEY");

  // The guide schema is the largest one the pipeline sends; make sure it converts.
  const guideSchema = zodTextFormat(Guide, "guide").schema;
  console.log(`guide JSON schema: ${JSON.stringify(guideSchema).length} chars`);

  for (const model of [CLAUDE_MODELS.cheap, CLAUDE_MODELS.quality]) {
    const t0 = Date.now();
    const r = await claudeStructured(key, {
      model,
      system: "Reply with the JSON asked for.",
      input: "Say which provider family you run on (one word), ok=true, note=null.",
      schema: Probe,
      name: "probe",
      maxTokens: 8000,
      effort: "low",
    });
    console.log(`${model} structured: ${Date.now() - t0} ms, parsed=${JSON.stringify(r.parsed)}, tokens in/out ${r.usage.input_tokens}/${r.usage.output_tokens}`);
  }

  let streamed = "";
  const t1 = Date.now();
  await claudeText(key, {
    model: CLAUDE_MODELS.quality,
    system: "Answer in one short sentence.",
    messages: [{ role: "user", content: "What does an OAuth redirect URI do?" }],
    maxTokens: 8000,
    effort: "low",
    onText: (d) => (streamed += d),
  });
  console.log(`${CLAUDE_MODELS.quality} streamed in ${Date.now() - t1} ms: ${streamed.trim()}`);
}

main().catch((e) => {
  console.error("FAILED:", e instanceof Error ? e.message : e);
  process.exit(1);
});
