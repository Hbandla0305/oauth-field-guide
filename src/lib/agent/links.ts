// Which URLs an agent-written guide may link to. Pure (no network), checked in scripts/ai-safety-check.ts.
//
// A guide may link to the provider's own root domain, or to a short list of documentation hosts whose
// pages are written by the companies that run them. Sites where anyone can post (github.com repos,
// Stack Overflow, community forums) can inform a claim, labelled unverified, but never become a link
// on our site. github.com is allowed only under the provider's own GitHub org, when that is known.

// Documentation written by the host's owner. Paths with user posts on these hosts are excluded below.
const OFFICIAL_DOC_HOSTS = /(^|\.)(learn\.microsoft\.com|docs\.github\.com|developers\.google\.com|support\.google\.com|developer\.mozilla\.org|oauth\.net|datatracker\.ietf\.org|rfc-editor\.org)$/;
const COMMUNITY_PATHS = /\/(answers|questions|thread|threads|community|forum|forums|discussions?)(\/|$)/i;

function parse(u: string): URL | null {
  if (typeof u !== "string" || !/^https:\/\/[^\s"'<>]+$/.test(u)) return null;
  try {
    return new URL(u);
  } catch {
    return null;
  }
}

const bare = (host: string) => host.toLowerCase().replace(/^www\./, "");

export type LinkPolicy = { root: string; githubOrg?: string | null };

export function linkAllowed(u: string | null | undefined, policy: LinkPolicy): boolean {
  const url = parse(u ?? "");
  if (!url) return false;
  const host = bare(url.hostname);
  const root = bare(policy.root);
  if (root && (host === root || host.endsWith(`.${root}`))) return true;
  if (host === "github.com") {
    const org = url.pathname.split("/")[1]?.toLowerCase();
    return Boolean(policy.githubOrg && org && org === policy.githubOrg.toLowerCase());
  }
  return OFFICIAL_DOC_HOSTS.test(host) && !COMMUNITY_PATHS.test(url.pathname);
}

// The provider's GitHub org, when its own docs link to one: the org linked most often from pages on
// the provider's root domain. Null when none of its own pages link to GitHub.
export function githubOrgFrom(pages: { url: string; markdown: string }[], root: string): string | null {
  const counts = new Map<string, number>();
  for (const p of pages) {
    const url = parse(p.url);
    if (!url || !(bare(url.hostname) === root || bare(url.hostname).endsWith(`.${root}`))) continue;
    for (const m of p.markdown.matchAll(/https:\/\/github\.com\/([A-Za-z0-9][A-Za-z0-9-]{0,38})(?=[/)\s"'#?]|$)/g)) {
      const org = m[1].toLowerCase();
      if (["orgs", "features", "marketplace", "settings", "apps", "login", "about", "pricing", "topics"].includes(org)) continue;
      counts.set(org, (counts.get(org) ?? 0) + 1);
    }
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

// Replaces URLs in free text that the policy doesn't allow with their host name in plain text, so a
// page can't plant a link (or a pasteable URL) in a summary, step or note.
export function stripUrls(text: string, policy: LinkPolicy): string {
  const hostOf = (u: string) => {
    try {
      return bare(new URL(u).hostname);
    } catch {
      return "a web page";
    }
  };
  return text
    .replace(/\[([^\]]*)\]\((https?:\/\/[^\s)]+)\)/g, (m, label: string, u: string) => (linkAllowed(u, policy) ? m : `${label} (${hostOf(u)})`))
    .replace(/\b(?:https?:\/\/|www\.)[^\s<>"'()\]]+/gi, (u) => {
      const trail = u.match(/[.,;:!?]+$/)?.[0] ?? "";
      const core = trail ? u.slice(0, -trail.length) : u;
      const full = /^www\./i.test(core) ? `https://${core}` : core;
      return linkAllowed(full, policy) && /^https:/i.test(full) ? u : `${hostOf(full)}${trail}`;
    });
}
