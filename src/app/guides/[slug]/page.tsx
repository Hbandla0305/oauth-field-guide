import type { Metadata } from "next";
import { cache } from "react";
import { notFound } from "next/navigation";
import { LIBRARY, isPendingReview, resolveSlug } from "@/lib/guides";
import { waitModelFor } from "@/lib/wait-models";
import { getGeneratedGuide } from "@/lib/db";
import { guideToMarkdown } from "@/lib/markdown";
import { GuideView } from "@/components/guide/guide-view";
import { PageTour } from "@/components/page-tour";
import { RelatedProviders } from "@/components/related-providers";
import { TOURS } from "@/lib/tours";
import { SITE_NAME } from "@/lib/site";
import { accountsLive } from "@/lib/auth";
import { PRICES } from "@/lib/credits";
import { guideDescription, guideJsonLd, guideTitle, guideUrl, jsonLdString } from "@/lib/seo";

type Props = { params: Promise<{ slug: string }> };

// Rendered per request: library guides come from memory (a few milliseconds) and live guides from
// the database, so a page visited before its guide existed is never served as a cached 404.
// ISR (generateStaticParams + revalidate) was tried: Next caches the not-found render for the full
// revalidate window (verified: x-nextjs-cache HIT on a 404), and lowering it per miss still serves
// the stale 404 once. Switching needs revalidatePath(`/guides/${slug}`) wherever a live guide is saved.
export const dynamic = "force-dynamic";

// A database error shows the error page instead of "not found". Cached per request, so metadata and
// the page share one database read.
const loadGuide = cache(async (slug: string) => {
  const key = resolveSlug(slug);
  return LIBRARY.find((g) => g.app.slug === key) ?? getGeneratedGuide(key);
});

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
    // Pending review guides are never indexed either.
    ...(guide.verification.status === "agent-generated" || isPendingReview(guide) ? { robots: { index: false, follow: false } } : {}),
  };
}

export default async function GuidePage({ params }: Props) {
  const guide = await loadGuide((await params).slug);
  if (!guide) notFound();

  const url = guideUrl(guide.app.slug);
  // A live guide no person has approved: it opens for whoever has the link (the person who ran it),
  // with a warning, no structured data, and no copyable prompts.
  const pending = isPendingReview(guide);
  const indexed = guide.verification.status !== "agent-generated" && !pending;
  // Prices show on the AI buttons only once accounts are switched on.
  const creditCosts = accountsLive() ? { question: PRICES.question, draft: PRICES.draft, pack: PRICES.pack } : null;

  return (
    <main className="mx-auto max-w-[1360px] px-5 pt-8 pb-32 sm:px-8">
      {indexed && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(guideJsonLd(guide)) }} />}
      <GuideView guide={guide} markdown={guideToMarkdown(guide, url)} creditCosts={creditCosts} pending={pending} waitModel={waitModelFor(guide.app.slug)} />
      <RelatedProviders guide={guide} />
      <PageTour id="guide" steps={TOURS.guide} />
    </main>
  );
}
