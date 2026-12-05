import { z } from "zod";
import { defineTool } from "../registry";
import { waitModelFor } from "@/lib/wait-models";
import { estimateWait, headlineRange, type Clock } from "@/lib/wait-model";
import { formatHours } from "@/lib/format";
import { libraryGuide, plain, SlugInput, slugFrom } from "./shared";

const ClockOut = z.object({
  headline: z.string(),
  typicalHours: z.number(),
  planForHours: z.number(),
  typical: z.string(),
  planFor: z.string(),
  handsOnHours: z.number(),
  handsOn: z.string(),
  criticalPath: z.array(z.string()),
});

const Output = z.discriminatedUnion("available", [
  z.object({
    available: z.literal(true),
    slug: z.string(),
    tier: z.string(),
    tierLabel: z.string(),
    note: z.string().nullable(),
    tiers: z.array(z.object({ id: z.string(), label: z.string(), scopes: z.array(z.string()) })),
    dev: ClockOut,
    prod: ClockOut,
    basis: z.string(),
    oldestObserved: z.string().nullable(),
  }),
  z.object({ available: z.literal(false), slug: z.string(), headline: z.string() }),
]);

export const estimateWaitTool = defineTool({
  name: "estimate_wait",
  description:
    "Computed wait for a provider from its wait model: typical and plan-for time until it works for you (dev) and until any user can connect (prod), your hands-on effort, evidence basis and the critical path. Pass tier for a specific scope tier; the result lists the tiers available. Returns available: false with the guide's range when no model exists.",
  risk: "read",
  input: z.object({ slug: SlugInput, tier: z.string().trim().max(60).optional().describe("Tier id from a previous result, e.g. restricted. Default: the model's default tier.") }).strict(),
  output: Output,
  async run(input, ctx) {
    const guide = libraryGuide(slugFrom(input.slug, ctx));
    const slug = guide.app.slug;
    const model = waitModelFor(slug);
    if (!model) {
      return { available: false as const, slug, headline: `Works for you: ${plain(guide.verdict.timeToDev.range)}. Any user can connect: ${plain(guide.verdict.timeToProd.range)}.` };
    }
    const est = estimateWait(model, { tier: input.tier });
    const labels = new Map(model.parts.map((p) => [p.id, plain(p.label)]));
    const clock = (c: Clock) => ({
      headline: headlineRange(c),
      typicalHours: c.typical,
      planForHours: c.planFor,
      typical: formatHours(c.typical),
      planFor: formatHours(c.planFor),
      handsOnHours: c.handsOn.typical,
      handsOn: formatHours(c.handsOn.typical, "effort"),
      criticalPath: c.path.map((id) => labels.get(id) ?? id),
    });
    const unknownTier = input.tier && input.tier !== est.tier;
    return {
      available: true as const,
      slug,
      tier: est.tier,
      tierLabel: plain(model.tiers.find((t) => t.id === est.tier)?.label ?? est.tier),
      note: unknownTier ? `Tier "${input.tier}" is not in this model; used the default tier "${est.tier}".` : null,
      tiers: model.tiers.map((t) => ({ id: t.id, label: plain(t.label), scopes: t.scopes.slice(0, 8) })),
      dev: clock(est.dev),
      prod: clock(est.prod),
      basis: est.basis,
      oldestObserved: est.oldestObserved,
    };
  },
});
