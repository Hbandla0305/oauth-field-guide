// Names that belong to a library guide. A live run whose screened name matches a library provider
// but whose website is on a different domain is someone else's site using that name, so it is
// refused and pointed at the library guide. Pure, checked in scripts/ai-safety-check.ts.
import { getDomain } from "tldts";

type LibraryEntry = { app: { name: string; slug: string; website: string } };

const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

function root(urlOrHost: string): string {
  try {
    const host = (urlOrHost.includes("://") ? new URL(urlOrHost).hostname : urlOrHost).toLowerCase().replace(/^www\./, "");
    return getDomain(host, { allowPrivateDomains: true }) ?? host;
  } catch {
    return "";
  }
}

// Every name a library guide answers to: its slug, its name, its name without the bracketed
// product ("Google (Gmail)" -> "google"), and the aliases people type for it.
export function reservedNames(g: LibraryEntry, aliases: Record<string, string>): Set<string> {
  const names = new Set([g.app.slug, key(g.app.name), key(g.app.name.replace(/\s*\(.*\)\s*/g, " "))]);
  for (const [from, to] of Object.entries(aliases)) if (to === g.app.slug) names.add(from);
  names.delete("");
  return names;
}

export type ReservedMatch = { guide: LibraryEntry; sameSite: boolean };

// The library guide a screened app's name belongs to, and whether it is on that guide's own site.
export function reservedMatch(screen: { name: string; slug: string; website: string }, library: LibraryEntry[], aliases: Record<string, string>): ReservedMatch | null {
  const candidates = new Set([key(screen.slug), key(screen.name), key(screen.name.replace(/\s*\(.*\)\s*/g, " "))]);
  for (const g of library) {
    const names = reservedNames(g, aliases);
    if (![...candidates].some((c) => names.has(c))) continue;
    const site = root(g.app.website);
    return { guide: g, sameSite: Boolean(site) && root(screen.website) === site };
  }
  return null;
}
