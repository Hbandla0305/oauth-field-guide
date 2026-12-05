import { z } from "zod";

// How we know a claim is true. Shown next to every claim in the UI.
//   tested     – we (or the agent) observed it directly: a setup attempt or a live probe
//   sourced    – stated in a cited source (official docs preferred)
//   inferred   – reasoned from sources but not stated outright
//   unverified – reported somewhere (forums, older docs) but not confirmed
export const EvidenceLabel = z.enum(["tested", "sourced", "inferred", "unverified"]);

export const Evidence = z.object({
  label: EvidenceLabel,
  sourceIds: z.array(z.string()),
  note: z.string().nullable(),
});

const Hours = z.object({ min: z.number(), max: z.number() });

export const Difficulty = z.enum(["trivial", "moderate", "hard", "gated"]);
export const StepOwner = z.enum(["agent", "human", "wait"]);

export const Guide = z.object({
  app: z.object({
    name: z.string(),
    slug: z.string(),
    website: z.string(),
    developerPortal: z.string(),
    category: z.string(),
  }),
  // Direct links to the provider's own pages, shown as quick links at the top of a guide.
  officialDocs: z.array(
    z.object({
      kind: z.enum(["oauth", "scopes", "review", "console", "api", "changelog"]),
      label: z.string(),
      url: z.string(),
    }),
  ),
  verdict: z.object({
    difficulty: Difficulty,
    summary: z.string(),
    // range is the short headline ("6–16 weeks"); hours drive the timeline bar.
    timeToDev: z.object({ range: z.string(), hours: Hours, evidence: Evidence }),
    timeToProd: z.object({
      range: z.string(),
      hours: Hours,
      // The path the headline assumes, when time depends on scopes or scale.
      assumes: z.string(),
      waitingOn: z.string(),
      evidence: Evidence,
    }),
    cost: z.string().nullable(),
  }),
  prerequisites: z.array(
    z.object({ item: z.string(), why: z.string(), evidence: Evidence }),
  ),
  scopeTiers: z.array(
    z.object({
      tier: z.string(),
      examples: z.array(z.string()),
      reviewRequired: z.boolean(),
      time: z.string(),
      impact: z.string(),
      evidence: Evidence,
    }),
  ),
  steps: z.array(
    z.object({
      title: z.string(),
      owner: StepOwner,
      detail: z.string(),
      url: z.string().nullable(),
      duration: z.string().nullable(),
      evidence: Evidence,
    }),
  ),
  agentCanDo: z.array(z.string()),
  humanMustDo: z.array(z.string()),
  blockers: z.array(
    z.object({
      symptom: z.string(),
      cause: z.string(),
      fix: z.string(),
      evidence: Evidence,
    }),
  ),
  nuances: z.array(z.object({ text: z.string(), evidence: Evidence })),
  sources: z.array(
    z.object({ id: z.string(), title: z.string(), url: z.string() }),
  ),
  verification: z.object({
    // human-verified: checked by a person. agent-researched: built offline by research
    // agents and link-checked. agent-generated: written live by the in-app agent.
    status: z.enum(["human-verified", "agent-researched", "agent-generated"]),
    lastChecked: z.string(),
    // Set when a person has checked the guide; corrections record what that check changed.
    reviewedOn: z.string().nullable(),
    corrections: z.array(z.object({ claim: z.string(), before: z.string(), after: z.string(), source: z.string() })),
    tested: z.array(z.string()),
    openQuestions: z.array(z.string()),
  }),
});

// What the agent actually did, recorded by our code during a live run (never written by the
// model). Kept out of the model's output schema; stored alongside the guide.
export const LogStep = z.enum(["identify", "probe", "read", "attempt", "dig", "links", "audit"]);
export const ResearchLog = z.array(
  z.object({
    step: LogStep,
    title: z.string(),
    details: z.array(z.string()),
  }),
);

export const StoredGuide = Guide.extend({ researchLog: ResearchLog.optional() });

export type Guide = z.infer<typeof StoredGuide>;
export type ResearchLog = z.infer<typeof ResearchLog>;
export type Evidence = z.infer<typeof Evidence>;
export type Difficulty = z.infer<typeof Difficulty>;

// ---------------------------------------------------------------------------------------------
// Wait model (E1): the parts of the process behind "how long until it works", one file per
// library guide in src/data/wait-models/<slug>.json. The headline waits are computed from these
// by estimateWait() in ./wait-model. Contract and rules: docs/WAIT_MODEL.md.

// Calendar hours (1 day = 24, 1 week = 168, 1 month = 720).
export const WaitHours = z
  .object({ min: z.number().nonnegative(), typical: z.number().nonnegative(), max: z.number().nonnegative() })
  .refine((h) => h.min <= h.typical && h.typical <= h.max, { message: "needs min <= typical <= max" });

export const WaitPartKind = z.enum([
  "hands-on",
  "verification",
  "artifacts",
  "review-queue",
  "change-rounds",
  "security-assessment",
  "partner-approval",
  "fixed-calendar",
  // Thresholds that depend on your own installs (e.g. a minimum of active workspaces).
  "adoption",
]);

const KebabId = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "kebab-case id");

export const WaitPart = z.object({
  id: KebabId,
  kind: WaitPartKind,
  label: z.string().min(1),
  // dev: before it works for you. prod: before any user can connect (after every dev part).
  clock: z.enum(["dev", "prod"]),
  who: z.enum(["you", "provider", "third-party"]),
  hours: WaitHours,
  // Your own effort inside the part; null when you only wait.
  handsOnHours: WaitHours.nullable(),
  after: z.array(z.string()),
  // null: every tier. Otherwise the tier ids the part applies to.
  tiers: z.array(z.string()).min(1).nullable(),
  // null: always happens. Otherwise the chance it happens (change rounds, optional parts).
  probability: z.number().min(0).max(1).nullable(),
  evidence: Evidence,
  // YYYY or YYYY-MM the source describes.
  observedOn: z.string().regex(/^\d{4}(-(0[1-9]|1[0-2]))?$/, "YYYY or YYYY-MM").nullable(),
  // v1.1: an approval each customer's admin gives (tenant admin consent, org owner approval).
  // Counted once in the clocks, for the first customer.
  perCustomer: z.boolean().optional(),
  // v1.1: repeats on a schedule (e.g. a yearly reassessment). Left out of both clocks.
  recurring: z.literal("yearly").optional(),
});

export const WaitTier = z.object({
  id: KebabId,
  label: z.string().min(1),
  scopes: z.array(z.string()),
  // v1.1: "distribution" tiers differ in how the app is distributed (unlisted vs listed), not in
  // scopes. Missing means "scope".
  kind: z.enum(["scope", "distribution"]).optional(),
});

export const WaitModel = z.object({
  version: z.literal(1),
  slug: z.string().min(1),
  researchedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD"),
  // Least to most access.
  tiers: z.array(WaitTier).min(1),
  defaultTier: z.string(),
  parts: z.array(WaitPart).min(1),
  sources: z.array(z.object({ id: z.string(), title: z.string(), url: z.string() })),
  notes: z.string().nullable(),
});

export type EvidenceLabel = z.infer<typeof EvidenceLabel>;
export type WaitHours = z.infer<typeof WaitHours>;
export type WaitPart = z.infer<typeof WaitPart>;
export type WaitTier = z.infer<typeof WaitTier>;
export type WaitModel = z.infer<typeof WaitModel>;
