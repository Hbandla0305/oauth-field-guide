// Loads the wait models bundled at build time (src/data/wait-models/*.json, indexed by
// scripts/index-guides.ts) and applies them to library guides, so every headline wait (guide page,
// search, SEO, markdown, social image) comes from the engine rather than a stored range.
import type { Guide, WaitModel } from "./guide-schema";
import { estimateWait, type WaitEstimate } from "./wait-model";
import { parseWaitModel } from "./wait-model-validate";
import { formatHours } from "./format";
import { RAW_WAIT_MODELS } from "@/data/wait-models-index";

// Invalid files are skipped rather than breaking the site; `npm run validate` reports them.
export const WAIT_MODELS: ReadonlyMap<string, WaitModel> = new Map(
  RAW_WAIT_MODELS.flatMap((raw) => {
    const { model } = parseWaitModel(raw);
    if (!model) console.warn(`Skipping invalid wait model: ${(raw as { slug?: string })?.slug}`);
    return model ? [[model.slug, model] as const] : [];
  }),
);

export function waitModelFor(slug: string): WaitModel | null {
  return WAIT_MODELS.get(slug) ?? null;
}

// The guide with its headline waits replaced by the computed ones (typical to plan-for, default
// tier). The stored evidence, assumptions and "waiting on" text are kept.
export function withComputedWait(guide: Guide, model: WaitModel | null = waitModelFor(guide.app.slug)): Guide {
  if (!model) return guide;
  const est = estimateWait(model);
  const clock = (c: WaitEstimate["dev"]) => ({ range: formatHours({ min: c.typical, max: c.planFor }), hours: { min: c.typical, max: c.planFor } });
  return {
    ...guide,
    verdict: {
      ...guide.verdict,
      timeToDev: { ...guide.verdict.timeToDev, ...clock(est.dev) },
      timeToProd: { ...guide.verdict.timeToProd, ...clock(est.prod) },
    },
  };
}
