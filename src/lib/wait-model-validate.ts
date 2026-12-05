// Parsing for wait models: the zod schema plus the structural checks in ./wait-model. Kept apart
// from the engine so the browser bundle never ships zod, and from the loader so scripts can
// validate files without the generated index.
import { WaitModel } from "./guide-schema";
import { waitModelProblems } from "./wait-model";

export type ParsedWaitModel = { model: WaitModel | null; problems: string[] };

// Schema plus the structural checks; a model is usable only with no problems.
export function parseWaitModel(raw: unknown): ParsedWaitModel {
  const parsed = WaitModel.safeParse(raw);
  if (!parsed.success) return { model: null, problems: parsed.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`) };
  const problems = waitModelProblems(parsed.data);
  return { model: problems.length ? null : parsed.data, problems };
}

// How far a stored headline is from the computed one: the ratio between the geometric middles of
// the two ranges (1 = same). Used by `npm run validate` to flag ranges to reconcile.
export function rangeDrift(stored: { min: number; max: number }, computed: { min: number; max: number }): number {
  const mid = (r: { min: number; max: number }) => Math.sqrt(Math.max(r.min, 0.05) * Math.max(r.max, 0.05));
  const a = mid(stored);
  const b = mid(computed);
  return Math.max(a, b) / Math.min(a, b);
}
