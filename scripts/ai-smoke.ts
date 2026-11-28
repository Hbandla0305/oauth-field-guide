// Checks each configured AI route with one tiny structured call.
// Usage: npm run ai-smoke   (reads .env.local; costs a fraction of a cent per provider)
import { z } from "zod";
import { zodTextFormat } from "openai/helpers/zod";
import { client, groqSafe, routes, type Tier } from "../src/lib/ai";
import { costOf } from "../src/lib/agent/config";

const Probe = z.object({ provider: z.string(), ok: z.boolean() });

async function main() {
  for (const tier of ["cheap", "answer", "quality"] as Tier[]) {
    const list = routes(tier);
    if (!list.length) console.log(`${tier}: no provider configured`);
    for (const r of list) {
      const t0 = Date.now();
      try {
        const res = await client(r.provider).responses.parse({
          model: r.model,
          instructions: "Reply with the JSON asked for.",
          input: [{ role: "user", content: "Say which provider family you run on (one word) and ok=true." }],
          text: { format: zodTextFormat(Probe, "probe") },
          reasoning: { effort: "low" },
          max_output_tokens: 400,
          store: false,
          ...groqSafe(r),
        });
        const usd = costOf(r.model, res.usage);
        console.log(`${tier.padEnd(8)} ${r.provider}/${r.model}: ok in ${Date.now() - t0} ms, parsed=${JSON.stringify(res.output_parsed)}, $${usd.toFixed(6)}`);
      } catch (err) {
        console.log(`${tier.padEnd(8)} ${r.provider}/${r.model}: FAILED in ${Date.now() - t0} ms: ${err instanceof Error ? err.message : err}`);
      }
    }
  }
}

main();
