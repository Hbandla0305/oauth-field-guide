import type { GuideSummary } from "@/lib/guides";

// Search matching shared by the library search and the command palette.
export const normalise = (s: string) => s.toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/[^a-z0-9]+/g, " ").trim();

export const haystack = (g: GuideSummary) => normalise(`${g.name} ${g.slug} ${g.category} ${g.aliases.join(" ")}`);

// Edit distance with adjacent swaps counted as one edit ("slak", "hubspt", "gihtub").
function distance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

// How far a typed word is from the closest word in a guide (also against same-length prefixes,
// so a half-typed typo still matches). Infinity when it's too far to be a typo.
export function closeness(word: string, g: GuideSummary): number {
  if (word.length < 3) return Infinity;
  const allowed = word.length <= 5 ? 1 : 2;
  let best = Infinity;
  for (const w of haystack(g).split(" ")) {
    best = Math.min(best, distance(word, w), w.length > word.length ? distance(word, w.slice(0, word.length)) + 0.5 : Infinity);
  }
  return best <= allowed ? best : Infinity;
}


// Exact matches first (by popularity), then close matches for typos. Used by the palette.
export function searchGuides(guides: GuideSummary[], query: string, limit = 8): GuideSummary[] {
  const words = normalise(query).split(" ").filter(Boolean);
  if (!words.length) return [...guides].sort((a, b) => a.popularity - b.popularity).slice(0, limit);
  const exact = guides.filter((g) => words.every((w) => haystack(g).includes(w))).sort((a, b) => a.popularity - b.popularity);
  if (exact.length) return exact.slice(0, limit);
  return guides
    .map((g) => ({ g, score: words.reduce((sum, w) => sum + (haystack(g).includes(w) ? 0 : closeness(w, g)), 0) }))
    .filter((x) => Number.isFinite(x.score))
    .sort((a, b) => a.score - b.score || a.g.popularity - b.g.popularity)
    .slice(0, Math.min(limit, 5))
    .map((x) => x.g);
}
