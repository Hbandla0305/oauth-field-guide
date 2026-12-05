import { z } from "zod";
import { defineTool } from "../registry";
import { waitModelFor } from "@/lib/wait-models";
import { estimateWait, headlineRange } from "@/lib/wait-model";
import { clip, libraryGuide, plain, SlugInput, slugFrom } from "./shared";

const Output = z.object({
  slug: z.string(),
  name: z.string(),
  status: z.string(),
  difficulty: z.string(),
  summary: z.string(),
  wait: z.object({
    dev: z.string(),
    prod: z.string(),
    computed: z.boolean(),
    assumes: z.string(),
    waitingOn: z.string(),
  }),
  cost: z.string().nullable(),
  prerequisites: z.array(z.string()),
  steps: z.array(z.object({ title: z.string(), owner: z.string() })),
  scopeTiers: z.array(z.object({ tier: z.string(), examples: z.array(z.string()), reviewRequired: z.boolean(), time: z.string() })),
  topBlockers: z.array(z.object({ symptom: z.string(), fix: z.string() })),
  humanMustDo: z.array(z.string()),
  officialDocs: z.array(z.object({ kind: z.string(), label: z.string(), url: z.string() })),
});

export const lookupGuide = defineTool({
  name: "lookup_guide",
  description:
    "Key facts from the library guide for one OAuth provider: verdict, wait headline, prerequisites, steps (with who does each), scope tiers with example scopes, top blockers and official docs. Use this first for any provider question.",
  risk: "read",
  input: z.object({ slug: SlugInput }).strict(),
  output: Output,
  async run(input, ctx) {
    const g = libraryGuide(slugFrom(input.slug, ctx));
    const model = waitModelFor(g.app.slug);
    const est = model ? estimateWait(model) : null;
    return {
      slug: g.app.slug,
      name: g.app.name,
      status: g.verification.status,
      difficulty: g.verdict.difficulty,
      summary: plain(g.verdict.summary),
      wait: {
        dev: est ? headlineRange(est.dev) : plain(g.verdict.timeToDev.range),
        prod: est ? headlineRange(est.prod) : plain(g.verdict.timeToProd.range),
        computed: Boolean(est),
        assumes: plain(g.verdict.timeToProd.assumes),
        waitingOn: plain(g.verdict.timeToProd.waitingOn),
      },
      cost: g.verdict.cost ? plain(g.verdict.cost) : null,
      prerequisites: g.prerequisites.slice(0, 8).map((p) => clip(plain(p.item), 200)),
      steps: g.steps.slice(0, 20).map((s) => ({ title: clip(plain(s.title), 160), owner: s.owner })),
      scopeTiers: g.scopeTiers.slice(0, 8).map((t) => ({
        tier: plain(t.tier),
        examples: t.examples.slice(0, 6),
        reviewRequired: t.reviewRequired,
        time: plain(t.time),
      })),
      topBlockers: g.blockers.slice(0, 5).map((b) => ({ symptom: clip(plain(b.symptom), 240), fix: clip(plain(b.fix), 300) })),
      humanMustDo: g.humanMustDo.slice(0, 10).map((h) => clip(plain(h), 200)),
      officialDocs: g.officialDocs.slice(0, 8).map((d) => ({ kind: d.kind, label: plain(d.label), url: d.url })),
    };
  },
});
