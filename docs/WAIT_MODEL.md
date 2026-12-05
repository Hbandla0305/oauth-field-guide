# Wait model (E1), contract v1.1

Purpose: compute "how long until it works for you" (dev clock) and "how long until any user can
connect" (prod clock) from the parts of the process, instead of one model-written range.

Code:

| What | Where |
| --- | --- |
| zod schema (`WaitModel`, `WaitPart`, `WaitTier`, `WaitHours`) | `src/lib/guide-schema.ts` |
| Engine (`estimateWait`, `headlineRange`, `waitModelProblems`), pure, browser-safe | `src/lib/wait-model.ts` |
| Parsing (`parseWaitModel`: schema plus structural checks), `rangeDrift` | `src/lib/wait-model-validate.ts` |
| Loader (`WAIT_MODELS`, `waitModelFor`, `withComputedWait`) | `src/lib/wait-models.ts` |
| Readings (`formatHours`) | `src/lib/format.ts` |
| Guide page panel (tier picker, clocks, breakdown) | `src/components/guide/wait-estimate.tsx` |
| Engine checks against fixtures | `scripts/wait-model-check.ts`, `scripts/fixtures/` |
| Accuracy eval | `scripts/wait-eval.ts` |

## Data: `src/data/wait-models/<slug>.json`

One file per library guide slug. The file name must equal `slug`. `npm run index-guides` (run by
`predev`, `prebuild` and `typecheck`) bundles every file into the gitignored
`src/data/wait-models-index.ts`; with no folder or no files the map is empty and the build still
passes.

```jsonc
{
  "version": 1,
  "slug": "google",
  "researchedOn": "2026-12-05",          // YYYY-MM-DD, the date this file was written
  // Tiers the person can pick on the guide page. Order = least to most access.
  "tiers": [
    { "id": "basic", "label": "Sign-in only", "scopes": ["openid", "email", "profile"] },
    { "id": "restricted", "label": "Read mail", "scopes": ["https://www.googleapis.com/auth/gmail.readonly"] },
    // v1.1, optional: "distribution" for tiers that differ in how the app is distributed
    // (unlisted vs listed) rather than in scopes. Missing means "scope". scopes may be [].
    { "id": "listed", "label": "Listed in the marketplace", "scopes": [], "kind": "distribution" }
  ],
  "defaultTier": "basic",                // the tier a typical AI agent integration needs
  "parts": [
    {
      "id": "create-app",                // unique, kebab-case
      "kind": "hands-on",                // hands-on | verification | artifacts | review-queue | change-rounds
                                         // | security-assessment | partner-approval | fixed-calendar | adoption (v1.1)
      "label": "Create the OAuth client in Google Cloud",
      "clock": "dev",                    // dev: before it works for you. prod: before any user can connect
      "who": "you",                      // you | provider | third-party
      "hours": { "min": 0.25, "typical": 0.5, "max": 2 },        // CALENDAR hours (day 24, week 168, month 720)
      "handsOnHours": { "min": 0.25, "typical": 0.5, "max": 2 }, // your own effort inside it; null when you only wait
      "after": [],                       // part ids that must finish first
      "tiers": null,                     // null = every tier; else the tier ids it applies to
      "probability": null,               // null = always; 0..1 = chance it happens
      "evidence": { "label": "sourced", "sourceIds": ["s1"], "note": null },
      "observedOn": "2026-10",           // YYYY or YYYY-MM the source describes; null if unknown
      "perCustomer": true,               // v1.1, optional: each customer's admin approves this
      "recurring": "yearly"              // v1.1, optional: repeats yearly; left out of both clocks
    }
  ],
  "sources": [{ "id": "s1", "title": "...", "url": "https://..." }],
  "notes": "One or two sentences on anything the parts can't express, or null."
}
```

All v1.1 fields are optional, so v1 files stay valid.

### Rules (`npm run validate` fails on these)

- Schema as above; `hours` and `handsOnHours` need `min <= typical <= max`; `handsOnHours.max`
  can't exceed `hours.max`.
- Unique part, tier and source ids. `defaultTier` and every id in a part's `tiers` are real tiers.
- Every id in `after` is a part. Prod parts may list dev ids; dev parts may not list prod ids. No
  cycles.
- Every `sourceId` exists; every source url is https. Sources nobody cites are allowed.
- Provider-side parts (`who` provider or third-party, or kind review-queue, security-assessment,
  partner-approval) with a number need `sourceIds`, unless the label is `inferred`.
- `unverified` parts need `observedOn`.
- No em or en dashes in any text (labels, notes, source titles).

Guidance for authors: provider-stated SLAs are `sourced`; dated developer reports are `unverified`;
your own reasoning is `inferred`. When sources disagree, widen min and max. Model "the reviewer
asks for changes" as `change-rounds` with a probability and the hours of one extra round. A third
party security assessment is its own part with `who: "third-party"`. Thresholds that depend on the
developer's own installs (10 active workspaces, 3 unaffiliated installs) are `adoption` parts.

### Warnings (`npm run validate` prints, never fails)

- A guide whose stored `verdict.timeToDev/timeToProd.hours` is more than 2x from the computed
  typical to plan-for range (geometric middles), when either side is a day or more. The page
  already shows the computed range; reconcile the stored one when convenient.
- A model whose slug has no library guide.

## Engine: `estimateWait(model, { tier? })`

Returns `{ tier, dev: Clock, prod: Clock, basis, oldestObserved, parts }` where
`Clock = { typical, planFor, min, handsOn: { typical }, path }` (hours; `path` is the critical
path's part ids in order) and `parts` gives each applicable part's typical `start`, `finish`,
`inTypical`, `inPlanFor` and `onPath`.

- Tier: the given one if it exists, else `defaultTier`. Parts apply when `tiers` is null or lists
  it.
- Schedule: a part starts when everything in its `after` has finished; prod parts also start no
  earlier than the end of every dev part. Its finish is start plus its duration. The dev clock is
  the latest dev finish; the prod clock is the latest finish overall. So parallel parts take the
  longest branch, not the sum.
- No prod parts for a tier: the prod clock equals the dev clock ("as soon as it works for you").
- Durations per measure:
  - typical: `hours.typical`; probabilistic parts count only when `probability >= 0.5`.
  - planFor (about p90): each part's spread is its widened max minus its typical. The max is
    widened per part: provider-side `inferred` x1.25, provider-side `unverified` x1.5, and x1.2 for
    any part whose `observedOn` is more than 18 months before `researchedOn` (a bare year counts as
    June). Probabilistic parts with `0.1 <= probability < 0.5` have typical 0 and their whole
    widened max as spread. Along a chain, planFor = typical + the root sum of squares of the
    spreads (independent delays don't all hit their worst case together; summing maxes overshot
    reality badly in the eval). At a join, the predecessor with the larger typical + spread wins.
    Dev feeds prod. Never below typical.
  - min: `hours.min`; probabilistic parts never count.
- Skipped parts (below the probability threshold for that measure, or `recurring`) keep their
  place in the chain with zero duration: their finish is the latest finish of their own `after`.
- `recurring` parts are in neither clock; the page lists them under "Also plan for".
- `perCustomer` parts count once (the first customer); the page notes that each new customer's
  admin approves it.
- `adoption` parts count like any other part; the page marks them as depending on how fast you
  get installs.
- handsOn: the sum of `handsOnHours.typical` over parts counted in typical (dev parts for dev,
  all for prod), parallel or not.
- basis: the weakest evidence on the prod critical path (tested > sourced > inferred >
  unverified). oldestObserved: the oldest `observedOn` on that path.
- Pure and deterministic. A cycle throws (validation reports it first).

`headlineRange(clock)` is the short headline, typical to plan-for ("6 to 10 weeks").
`formatHours` readings: "30 min", "3 hours", "Same day", "4 days", "6 weeks", "3 months", and
ranges like "3 to 5 days" or "Same day to 2 weeks".

## Where the computed values show

- Library guides with a model get their stored `verdict.timeToDev/timeToProd` `range` and `hours`
  replaced at load (`withComputedWait` in `LIBRARY`), default tier, typical to plan-for. Search,
  SEO description and JSON-LD, markdown export and the social image all read from there.
- The guide page panel recomputes both clocks in the browser for the picked tier; the server
  renders the default tier, so the content is right without scripts.

## Accuracy eval: `npm run wait-eval [-- --json] [--include-provider] [--eval file] [--models dir]`

Reads `src/data/wait-eval.json`:

```jsonc
{
  "cases": [{ "id": "...", "slug": "google", "tier": "restricted", "clock": "prod", "observedHours": 1500,
    "observedOn": "2026-05", "evidence": "firsthand", "source": { "title": "...", "url": "https://..." }, "note": null }],
  // Same row shape: approvals still pending when reported, so observedHours is a minimum.
  "lowerBounds": []
}
```

`evidence` is firsthand, practitioner-aggregate, secondhand or provider-statement (missing counts as
firsthand).

- **cases**: for each case whose slug has a valid model, observed vs typical vs plan-for, then the
  median of |ln(observed / typical)| as a ratio ("typical is within 1.6x of reality on median") and
  the share with observed <= plan-for. Provider-statement cases are listed separately and not
  scored by default, since the models are built largely from provider docs; `--include-provider`
  scores them too.
- **lowerBounds**: scored only on whether plan-for >= observedHours; a pending wait already past
  plan-for is a miss. Listed per row.
- Cases with no model are listed by slug and id. Missing or unknown tiers are scored on the
  default tier and marked.

Report only: always exits 0.
