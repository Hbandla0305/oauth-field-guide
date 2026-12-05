// E1 wait engine: computes the two clocks (works for you, any user can connect) from the parts of
// a wait model instead of a model-written range. Pure and deterministic, no I/O, safe to run in the
// browser (type-only imports, so zod is not shipped). Contract: docs/WAIT_MODEL.md.
import type { EvidenceLabel, WaitModel, WaitPart } from "./guide-schema";
import { formatHours } from "./format";

export type Clock = {
  typical: number;
  // About p90: what to put in a plan.
  planFor: number;
  min: number;
  handsOn: { typical: number };
  // Critical-path part ids, in order. The prod path starts with the dev path.
  path: string[];
};

export type PartTiming = {
  id: string;
  clock: WaitPart["clock"];
  // Hours from the start, on the typical schedule.
  start: number;
  finish: number;
  // Counted in the typical estimate (always-on, or probability >= 0.5).
  inTypical: boolean;
  // Counted in the plan-for estimate (always-on, or probability >= 0.1).
  inPlanFor: boolean;
  onPath: boolean;
};

export type WaitEstimate = {
  tier: string;
  dev: Clock;
  prod: Clock;
  // Weakest evidence on the any-user critical path.
  basis: EvidenceLabel;
  // Oldest observedOn on the any-user critical path.
  oldestObserved: string | null;
  // Every part that applies to the tier, in file order.
  parts: PartTiming[];
};

// The evidence ladder, strongest first.
export const EVIDENCE_ORDER: EvidenceLabel[] = ["tested", "sourced", "inferred", "unverified"];

// Plan-for widening. Weak evidence widens the provider side; old observations widen any part.
export const WIDEN = { inferred: 1.25, unverified: 1.5, stale: 1.2 } as const;
export const STALE_AFTER_MONTHS = 18;
export const TYPICAL_PROBABILITY = 0.5;
export const PLAN_FOR_PROBABILITY = 0.1;

const PROVIDER_KINDS = new Set<WaitPart["kind"]>(["review-queue", "security-assessment", "partner-approval"]);

// Waiting on someone else: the provider, a third party, or a provider-side kind of step.
export function isProviderSide(p: Pick<WaitPart, "who" | "kind">): boolean {
  return p.who !== "you" || PROVIDER_KINDS.has(p.kind);
}

// "2025" counts as mid-year; "2025-03" and "2025-03-14" as March.
function monthIndex(date: string): number {
  const [y, m] = date.split("-");
  return Number(y) * 12 + (m ? Number(m) - 1 : 5);
}

export function isStale(observedOn: string | null, researchedOn: string): boolean {
  return observedOn !== null && monthIndex(researchedOn) - monthIndex(observedOn) > STALE_AFTER_MONTHS;
}

// How much plan-for stretches one part's max.
export function widenFactor(p: WaitPart, researchedOn: string): number {
  let f = 1;
  if (isProviderSide(p) && p.evidence.label === "inferred") f *= WIDEN.inferred;
  if (isProviderSide(p) && p.evidence.label === "unverified") f *= WIDEN.unverified;
  if (isStale(p.observedOn, researchedOn)) f *= WIDEN.stale;
  return f;
}

export function tierFor(model: WaitModel, tier?: string | null): string {
  return tier && model.tiers.some((t) => t.id === tier) ? tier : model.defaultTier;
}

export function partsForTier(model: WaitModel, tier: string): WaitPart[] {
  return model.parts.filter((p) => p.tiers === null || p.tiers.includes(tier));
}

type Mode = "typical" | "planFor" | "min";

// Whether a part takes time in this mode. Skipped parts (recurring, or below the probability
// threshold) keep their place in the chain with zero duration: their finish is the latest finish
// of their own `after`.
function counts(p: WaitPart, mode: Mode): boolean {
  if (p.recurring) return false;
  if (p.probability === null) return true;
  if (mode === "typical") return p.probability >= TYPICAL_PROBABILITY;
  if (mode === "planFor") return p.probability >= PLAN_FOR_PROBABILITY;
  return false;
}

function duration(p: WaitPart, mode: Mode, researchedOn: string): number {
  if (!counts(p, mode)) return 0;
  if (mode === "typical") return p.hours.typical;
  if (mode === "min") return p.hours.min;
  return p.hours.max * widenFactor(p, researchedOn);
}

const DEV_END = "\u0000dev-end";

type Schedule = {
  start: Map<string, number>;
  finish: Map<string, number>;
  pred: Map<string, string | null>;
  devEnd: number;
  devLast: string | null;
  prodEnd: number;
  prodLast: string | null;
};

// Longest path through the parts. A part starts when everything in its `after` has finished; prod
// parts also wait for every dev part. Parts that don't count in this mode take no time but still
// pass their dependencies through, so a chain never breaks. Unknown `after` ids are ignored here
// (validation reports them); a cycle throws.
function schedule(parts: WaitPart[], mode: Mode, researchedOn: string): Schedule {
  const byId = new Map(parts.map((p) => [p.id, p]));
  const start = new Map<string, number>();
  const finish = new Map<string, number>();
  const pred = new Map<string, string | null>();
  const visiting = new Set<string>();
  let devEnd = 0;
  let devLast: string | null = null;

  const visit = (p: WaitPart): number => {
    const done = finish.get(p.id);
    if (done !== undefined) return done;
    if (visiting.has(p.id)) throw new Error(`Wait model has a cycle through "${p.id}"`);
    visiting.add(p.id);
    let s = 0;
    let from: string | null = null;
    if (p.clock === "prod" && devLast !== null) {
      s = devEnd;
      from = DEV_END;
    }
    for (const id of p.after) {
      const dep = byId.get(id);
      // A dev part never waits on a prod part (validation rejects it).
      if (!dep || (p.clock === "dev" && dep.clock === "prod")) continue;
      const f = visit(dep);
      if (from === null || f > s) {
        s = Math.max(s, f);
        from = id;
      }
    }
    visiting.delete(p.id);
    const f = s + duration(p, mode, researchedOn);
    start.set(p.id, s);
    finish.set(p.id, f);
    pred.set(p.id, from);
    return f;
  };

  const dev = parts.filter((p) => p.clock === "dev");
  for (const p of dev) {
    const f = visit(p);
    if (devLast === null || f > devEnd) {
      devEnd = f;
      devLast = p.id;
    }
  }
  let prodEnd = devEnd;
  let prodLast = devLast;
  for (const p of parts.filter((x) => x.clock === "prod")) {
    const f = visit(p);
    if (f > prodEnd) {
      prodEnd = f;
      prodLast = p.id;
    }
  }
  return { start, finish, pred, devEnd, devLast, prodEnd, prodLast };
}

// Plan-for (about p90). Summing every part's worst case on a chain overshoots badly, because the
// worst cases don't all happen together. Instead each part contributes its typical time plus a
// spread (its widened max minus its typical), and spreads on a chain add as a root sum of squares,
// the usual way independent delays combine. At each join the predecessor with the larger
// typical + spread wins. A part that only counts in plan-for (a change round with a 10 to 49%
// chance) has typical 0 and its whole widened max as spread.
function planForEnds(parts: WaitPart[], researchedOn: string): { dev: number; prod: number } {
  const byId = new Map(parts.map((p) => [p.id, p]));
  const memo = new Map<string, { t: number; v: number }>();
  const score = (x: { t: number; v: number }) => x.t + Math.sqrt(x.v);
  const later = (a: { t: number; v: number }, b: { t: number; v: number }) => (score(b) > score(a) ? b : a);
  let devEnd = { t: 0, v: 0 };

  const visit = (p: WaitPart): { t: number; v: number } => {
    const done = memo.get(p.id);
    if (done) return done;
    let s = p.clock === "prod" ? devEnd : { t: 0, v: 0 };
    for (const id of p.after) {
      const dep = byId.get(id);
      if (!dep || (p.clock === "dev" && dep.clock === "prod")) continue;
      s = later(s, visit(dep));
    }
    const t = counts(p, "typical") ? p.hours.typical : 0;
    const hi = counts(p, "planFor") ? p.hours.max * widenFactor(p, researchedOn) : t;
    const spread = Math.max(0, hi - t);
    const r = { t: s.t + t, v: s.v + spread * spread };
    memo.set(p.id, r);
    return r;
  };

  for (const p of parts.filter((x) => x.clock === "dev")) devEnd = later(devEnd, visit(p));
  let prodEnd = devEnd;
  for (const p of parts.filter((x) => x.clock === "prod")) prodEnd = later(prodEnd, visit(p));
  return { dev: score(devEnd), prod: score(prodEnd) };
}

// Walks back from the part that finishes last, keeping only parts that take time in this mode.
function backtrack(s: Schedule, last: string | null, byId: Map<string, WaitPart>, mode: Mode): string[] {
  const path: string[] = [];
  const seen = new Set<string>();
  let id = last;
  while (id !== null && !seen.has(id)) {
    seen.add(id);
    if (id === DEV_END) {
      id = s.devLast;
      continue;
    }
    const p = byId.get(id)!;
    if (counts(p, mode)) path.push(id);
    id = s.pred.get(id) ?? null;
  }
  return path.reverse();
}

const round = (h: number) => Math.round(h * 100) / 100;

export function estimateWait(model: WaitModel, opts: { tier?: string | null } = {}): WaitEstimate {
  const tier = tierFor(model, opts.tier);
  const parts = partsForTier(model, tier);
  const byId = new Map(parts.map((p) => [p.id, p]));
  const typ = schedule(parts, "typical", model.researchedOn);
  const plan = planForEnds(parts, model.researchedOn);
  const low = schedule(parts, "min", model.researchedOn);

  const devPath = backtrack(typ, typ.devLast, byId, "typical");
  const prodPath = backtrack(typ, typ.prodLast, byId, "typical");
  const onPath = new Set(prodPath);
  const effort = (clock: "dev" | "prod") =>
    parts.filter((p) => (clock === "prod" || p.clock === "dev") && counts(p, "typical")).reduce((sum, p) => sum + (p.handsOnHours?.typical ?? 0), 0);

  const dev: Clock = {
    typical: round(typ.devEnd),
    planFor: round(Math.max(plan.dev, typ.devEnd)),
    min: round(Math.min(low.devEnd, typ.devEnd)),
    handsOn: { typical: round(effort("dev")) },
    path: devPath,
  };
  const prod: Clock = {
    typical: round(typ.prodEnd),
    planFor: round(Math.max(plan.prod, typ.prodEnd)),
    min: round(Math.min(low.prodEnd, typ.prodEnd)),
    handsOn: { typical: round(effort("prod")) },
    path: prodPath,
  };

  const pathParts = (prodPath.length ? prodPath : devPath).map((id) => byId.get(id)!);
  const basis = pathParts.length
    ? pathParts.reduce<EvidenceLabel>((weakest, p) => (EVIDENCE_ORDER.indexOf(p.evidence.label) > EVIDENCE_ORDER.indexOf(weakest) ? p.evidence.label : weakest), "tested")
    : "unverified";
  const observed = pathParts.flatMap((p) => (p.observedOn ? [p.observedOn] : []));
  const oldestObserved = observed.length ? observed.reduce((a, b) => (monthIndex(b) < monthIndex(a) ? b : a)) : null;

  return {
    tier,
    dev,
    prod,
    basis,
    oldestObserved,
    parts: parts.map((p) => ({
      id: p.id,
      clock: p.clock,
      start: round(typ.start.get(p.id) ?? 0),
      finish: round(typ.finish.get(p.id) ?? 0),
      inTypical: counts(p, "typical"),
      inPlanFor: counts(p, "planFor"),
      onPath: onPath.has(p.id),
    })),
  };
}

// The short headline range for one clock: typical to plan-for ("6 to 10 weeks").
export function headlineRange(c: Clock): string {
  return formatHours({ min: c.typical, max: c.planFor });
}

// Structural checks zod can't express. Returns human-readable problems; empty means valid.
export function waitModelProblems(model: WaitModel): string[] {
  const out: string[] = [];
  const dupes = (ids: string[]) => [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))];
  const tierIds = new Set(model.tiers.map((t) => t.id));
  const sourceIds = new Set(model.sources.map((s) => s.id));
  const byId = new Map(model.parts.map((p) => [p.id, p]));

  for (const id of dupes(model.parts.map((p) => p.id))) out.push(`duplicate part id "${id}"`);
  for (const id of dupes(model.tiers.map((t) => t.id))) out.push(`duplicate tier id "${id}"`);
  for (const id of dupes(model.sources.map((s) => s.id))) out.push(`duplicate source id "${id}"`);
  if (!tierIds.has(model.defaultTier)) out.push(`defaultTier "${model.defaultTier}" is not a tier`);
  for (const s of model.sources) {
    if (!/^https:\/\/[^\s/]+/.test(s.url)) out.push(`source "${s.id}" url must be https`);
  }

  for (const p of model.parts) {
    const at = `part "${p.id}"`;
    for (const id of p.after) {
      const dep = byId.get(id);
      if (!dep) out.push(`${at}: after "${id}" is not a part`);
      else if (id === p.id) out.push(`${at}: lists itself in after`);
      else if (p.clock === "dev" && dep.clock === "prod") out.push(`${at}: a dev part can't wait on prod part "${id}"`);
    }
    for (const t of p.tiers ?? []) if (!tierIds.has(t)) out.push(`${at}: tier "${t}" is not a tier`);
    for (const id of p.evidence.sourceIds) if (!sourceIds.has(id)) out.push(`${at}: unknown sourceId "${id}"`);
    if (isProviderSide(p) && p.hours.max > 0 && p.evidence.label !== "inferred" && p.evidence.sourceIds.length === 0) {
      out.push(`${at}: provider-side numbers need evidence sourceIds (or label inferred)`);
    }
    if (p.evidence.label === "unverified" && !p.observedOn) out.push(`${at}: unverified reports need observedOn`);
    if (p.observedOn && monthIndex(p.observedOn) > monthIndex(model.researchedOn) && p.observedOn.length > 4) {
      out.push(`${at}: observedOn is after researchedOn`);
    }
    if (p.handsOnHours && p.handsOnHours.max > p.hours.max) out.push(`${at}: handsOnHours.max is more than hours.max`);
    if (p.probability === 0) out.push(`${at}: probability 0 never happens; remove the part`);
  }

  // Cycles (dev -> prod edges are already reported above and skipped here).
  const state = new Map<string, 1 | 2>();
  const walk = (id: string, trail: string[]): void => {
    if (state.get(id) === 2) return;
    if (state.get(id) === 1) {
      out.push(`cycle: ${[...trail.slice(trail.indexOf(id)), id].join(" -> ")}`);
      return;
    }
    state.set(id, 1);
    const p = byId.get(id)!;
    for (const d of p.after) {
      const dep = byId.get(d);
      if (dep && !(p.clock === "dev" && dep.clock === "prod")) walk(d, [...trail, id]);
    }
    state.set(id, 2);
  };
  for (const p of model.parts) walk(p.id, []);

  // No em or en dashes in any text (urls excluded).
  const texts: [string, string | null][] = [
    ["notes", model.notes],
    ...model.tiers.map((t): [string, string] => [`tier "${t.id}" label`, t.label]),
    ...model.sources.map((s): [string, string] => [`source "${s.id}" title`, s.title]),
    ...model.parts.flatMap((p): [string, string | null][] => [
      [`part "${p.id}" label`, p.label],
      [`part "${p.id}" evidence note`, p.evidence.note],
    ]),
  ];
  for (const [where, text] of texts) if (text && /[–—]/.test(text)) out.push(`${where}: no em or en dashes`);
  return out;
}
