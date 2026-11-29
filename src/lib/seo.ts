import type { Guide } from "./guide-schema";
import { formatRange } from "./format";
import { popularity } from "./popular";
import { SITE_NAME, SITE_URL } from "./site";

const TITLE_MAX = 60;

// Console palette as hex for next/og (no oklch there): warm paper, ink, muted, rule.
export const OG = { paper: "#F8F6F1", ink: "#1F1A17", muted: "#6B635C", line: "#E3DED5" };

export const guideUrl = (slug: string) => `${SITE_URL}/guides/${slug}`;

// "Google (Gmail, Calendar, Drive)" -> "Google"; "QuickBooks Online (Intuit)" -> "QuickBooks Online".
export function shortName(name: string): string {
  return name.replace(/\s*\([^)]*\)\s*/g, " ").trim() || name;
}

// Products named in the parentheses, which people search for by name ("confluence oauth").
function products(name: string): string[] {
  const m = name.match(/\(([^)]*)\)/);
  return m ? m[1].split(",").map((s) => s.trim()).filter(Boolean) : [];
}

// "6–10 weeks" -> "after 6 to 10 weeks"; "Same day" -> "same day".
export function waitPhrase(range: string, lead: string): string {
  const r = formatRange(range);
  return /^\d/.test(r) ? `${lead} ${r}` : r.charAt(0).toLowerCase() + r.slice(1);
}

// Search-shaped, under ~60 characters: the longest pattern that fits wins.
export function guideTitle(guide: Guide): string {
  const app = shortName(guide.app.name);
  const extra = products(guide.app.name);
  // Only for umbrella names ("Atlassian (Jira, Confluence)"), not a qualifier like "(Intuit)".
  const withProducts = extra.length >= 2 ? `${extra.slice(0, -1).join(", ")} and ${extra[extra.length - 1]}` : null;
  const candidates = [
    `${app} OAuth setup: app registration, scopes, approval time`,
    withProducts && `${withProducts} OAuth setup: scopes and approval time`,
    `${app} OAuth setup: scopes and approval time`,
    `${app} OAuth app setup and approval time`,
    `${app} OAuth setup`,
  ].filter((t): t is string => Boolean(t));
  return candidates.find((t) => t.length <= TITLE_MAX) ?? candidates[candidates.length - 1];
}

export function guideDescription(guide: Guide): string {
  const { timeToDev, timeToProd } = guide.verdict;
  return `Works in dev ${waitPhrase(timeToDev.range, "in")}; any user can connect ${waitPhrase(timeToProd.range, "after")}. Steps, scopes, review and fixes, with sources.`;
}

export const lastModified = (guide: Guide) => guide.verification.reviewedOn ?? guide.verification.lastChecked;

// Related guides: same category first, then the most popular, never the guide itself.
export function relatedGuides(guide: Guide, library: Guide[], count = 6): Guide[] {
  const others = library.filter((g) => g.app.slug !== guide.app.slug);
  const byPopularity = (a: Guide, b: Guide) => popularity(a.app.slug) - popularity(b.app.slug);
  const same = others.filter((g) => g.app.category === guide.app.category).sort(byPopularity);
  const rest = others.filter((g) => g.app.category !== guide.app.category).sort(byPopularity);
  // At least 4: top up a thin category with popular guides.
  const picked = same.slice(0, count);
  return picked.length >= 4 ? picked : [...picked, ...rest].slice(0, Math.max(4, picked.length));
}

const ORG = { "@type": "Organization", name: SITE_NAME, url: SITE_URL };

export function guideJsonLd(guide: Guide): object[] {
  const url = guideUrl(guide.app.slug);
  const app = shortName(guide.app.name);
  const modified = lastModified(guide);
  const out: object[] = [
    {
      "@context": "https://schema.org",
      "@type": "TechArticle",
      headline: guideTitle(guide),
      description: guideDescription(guide),
      url,
      mainEntityOfPage: url,
      dateModified: modified,
      author: ORG,
      publisher: ORG,
      about: guide.app.name,
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Guides", item: `${SITE_URL}/#guides` },
        { "@type": "ListItem", position: 2, name: app, item: url },
      ],
    },
  ];
  if (guide.steps.length) {
    out.push({
      "@context": "https://schema.org",
      "@type": "HowTo",
      name: `Set up ${app} OAuth`,
      url,
      step: guide.steps.map((s, i) => ({
        "@type": "HowToStep",
        position: i + 1,
        name: s.title,
        text: s.detail,
        ...(s.url ? { url: s.url } : {}),
      })),
    });
  }
  if (guide.blockers.length) {
    out.push({
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: guide.blockers.map((b) => ({
        "@type": "Question",
        name: b.symptom,
        acceptedAnswer: { "@type": "Answer", text: `${b.cause} ${b.fix}` },
      })),
    });
  }
  return out;
}

// Safe inside <script>: no "</script>" or HTML comment can break out.
export function jsonLdString(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
