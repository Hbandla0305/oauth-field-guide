import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LIBRARY, resolveSlug } from "@/lib/guides";
import { getGeneratedGuide } from "@/lib/db";
import { guideToMarkdown } from "@/lib/markdown";
import { GuideView } from "@/components/guide/guide-view";
import { PageTour } from "@/components/page-tour";
import { RelatedProviders } from "@/components/related-providers";
import { TOURS } from "@/lib/tours";
import { SITE_NAME } from "@/lib/site";
import { authConfigured } from "@/lib/auth";
import { FREE_QUESTIONS_PER_DAY, PRICES } from "@/lib/credits";
import { guideDescription, guideJsonLd, guideTitle, guideUrl, jsonLdString } from "@/lib/seo";

type Props = { params: Promise<{ slug: string }> };

// Rendered per request: library guides come from memory (a few milliseconds) and live guides from
// the database, so a page visited before its guide existed is never served as a cached 404.
// ISR (generateStaticParams + revalidate) was tried: Next caches the not-found render for the full
// revalidate window (verified: x-nextjs-cache HIT on a 404), and lowering it per miss still serves
// the stale 404 once. Switching needs revalidatePath(`/guides/${slug}`) wherever a live guide is saved.
export const dynamic = "force-dynamic";

// A database error shows the error page instead of "not found".
async function loadGuide(slug: string) {
  const key = resolveSlug(slug);
  return LIBRARY.find((g) => g.app.slug === key) ?? getGeneratedGuide(key);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const guide = await loadGuide((await params).slug);
  if (!guide) return { title: "Guide not found" };
  const title = guideTitle(guide);
  const description = guideDescription(guide);
  const url = guideUrl(guide.app.slug);
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    openGraph: { type: "article", url, title, description, siteName: SITE_NAME, modifiedTime: guide.verification.reviewedOn ?? guide.verification.lastChecked },
    twitter: { card: "summary_large_image", title, description },
    // Guides the live agent wrote from pages anyone could have published: not indexed, links not followed.
    ...(guide.verification.status === "agent-generated" ? { robots: { index: false, follow: false } } : {}),
  };
}

export default async function GuidePage({ params }: Props) {
  const guide = await loadGuide((await params).slug);
  if (!guide) notFound();

  const url = guideUrl(guide.app.slug);
  const indexed = guide.verification.status !== "agent-generated";
  // Prices show on the AI buttons only once accounts are switched on.
  const creditCosts = authConfigured() ? { draft: PRICES.draft, pack: PRICES.pack, freeQuestionsPerDay: FREE_QUESTIONS_PER_DAY } : null;

  return (
    <main className="mx-auto max-w-[1360px] px-5 pt-8 pb-32 sm:px-8">
      {indexed && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(guideJsonLd(guide)) }} />}
      <GuideView guide={guide} markdown={guideToMarkdown(guide, url)} creditCosts={creditCosts} />
      <RelatedProviders guide={guide} />
      <PageTour id="guide" steps={TOURS.guide} />
    </main>
  );
}
