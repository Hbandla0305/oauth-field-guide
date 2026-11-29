import type { MetadataRoute } from "next";
import { LIBRARY } from "@/lib/guides";
import { LATEST } from "@/lib/releases";
import { lastModified } from "@/lib/seo";
import { SITE_URL } from "@/lib/site";

// Home, the product pages, the legal pages and every library guide. Agent-generated guides are noindex, so left out.
export default function sitemap(): MetadataRoute.Sitemap {
  const guides = LIBRARY.filter((g) => g.verification.status !== "agent-generated");
  const newest = guides.map(lastModified).sort().at(-1);
  return [
    { url: `${SITE_URL}/`, lastModified: newest, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE_URL}/guides`, lastModified: newest, changeFrequency: "weekly", priority: 0.9 },
    { url: `${SITE_URL}/how-it-works`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${SITE_URL}/agent`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${SITE_URL}/pricing`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${SITE_URL}/use`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/releases`, lastModified: LATEST.date, changeFrequency: "monthly", priority: 0.4 },
    { url: `${SITE_URL}/privacy`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${SITE_URL}/terms`, changeFrequency: "yearly", priority: 0.3 },
    ...guides.map((g) => ({
      url: `${SITE_URL}/guides/${g.app.slug}`,
      lastModified: lastModified(g),
      changeFrequency: "monthly" as const,
      priority: 0.8,
    })),
  ];
}
