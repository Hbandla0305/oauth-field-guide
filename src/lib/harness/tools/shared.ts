// Helpers shared by the harness tools. Library guides only: tools never read the database.
import { z } from "zod";
import type { Guide } from "@/lib/guide-schema";
import { LIBRARY, resolveSlug, summarise } from "@/lib/guides";
import { searchGuides } from "@/lib/search";
import { formatRange } from "@/lib/format";
import type { ToolContext } from "../types";

export const SlugInput = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9][a-z0-9-]{0,59}$/, "a guide slug like google or slack")
  .optional()
  .describe("Library guide slug, e.g. google, slack. Defaults to the run's provider.");

export class ToolError extends Error {}

// The slug the tool should use: the input's, else the run's own provider.
export function slugFrom(input: string | undefined, ctx: Pick<ToolContext, "slug">): string {
  const slug = input ?? ctx.slug ?? null;
  if (!slug) throw new ToolError("No provider given. Pass slug (for example google or slack).");
  return slug;
}

export function closeMatches(query: string, limit = 5): string[] {
  return searchGuides(LIBRARY.map(summarise), query.replace(/-/g, " "), limit).map((g) => g.slug);
}

// A library guide by slug or alias. Unknown slugs throw with the closest matches, so the model can retry.
export function libraryGuide(slug: string): Guide {
  const key = resolveSlug(slug);
  const guide = LIBRARY.find((g) => g.app.slug === key);
  if (guide) return guide;
  const near = closeMatches(slug);
  throw new ToolError(`No library guide for "${slug}".${near.length ? ` Close matches: ${near.join(", ")}.` : " Try a provider name like google, slack or github."}`);
}

// Stored ranges use an en dash ("6–10 weeks"); everything the tools return reads "6 to 10 weeks".
export const plain = (s: string) => formatRange(s).replace(/\s*[–—]\s*/g, ", ");

export const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
