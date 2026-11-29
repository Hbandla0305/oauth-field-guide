import type { Metadata } from "next";
import Link from "next/link";
import { GuideSearch } from "@/components/guide-search";
import { Counters, type Counter } from "@/components/home/counters";
import { TextReveal } from "@/components/ui/text-reveal";
import { LIBRARY, recentGenerated, summarise } from "@/lib/guides";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Every OAuth provider, ranked by the wait",
  description: `Search ${LIBRARY.length} OAuth providers by name or category, and filter by difficulty. Each guide gives the setup steps, the review wait before any user can connect, and the sources behind every claim.`,
  alternates: { canonical: "/guides" },
};

export default async function GuidesPage() {
  const guides = [...LIBRARY, ...(await recentGenerated())].map(summarise);
  // Counted from the library on the server, so the real numbers are in the HTML.
  const counters: Counter[] = [
    { value: LIBRARY.length, label: "providers in the library" },
    { value: LIBRARY.reduce((n, g) => n + g.sources.length, 0), label: "official sources cited" },
    { value: LIBRARY.reduce((n, g) => n + g.steps.length, 0), label: "setup steps, each with who does it" },
    { value: LIBRARY.filter((g) => g.scopeTiers.some((t) => t.reviewRequired)).length, label: "make you pass a review for some permissions" },
  ];

  return (
    <main className="mx-auto max-w-[1360px] px-5 sm:px-8">
      <section className="grid gap-10 pt-14 pb-14 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-end lg:gap-16 lg:pt-20">
        <div className="flex flex-col gap-5">
          <TextReveal as="h1" text={`${guides.length} providers, ranked by the wait`} className="max-w-[14ch] text-[clamp(2.5rem,5vw,4.25rem)] leading-[1.04]" />
          <p className="max-w-[48ch] text-xl leading-normal text-ink-2">Search by name or category. Anything missing goes to the live agent, which researches it in about two minutes.</p>
        </div>
        <p className="max-w-[52ch] text-[0.9375rem] text-muted lg:justify-self-end">
          Every wait is the time until <em className="not-italic text-ink">any</em> user can connect, not just you. Each guide links its sources;{" "}
          <Link href="/how-it-works#evidence" className="underline decoration-line-2 underline-offset-4 hover:text-person">
            how we label what we know
          </Link>
          .
        </p>
      </section>

      <section aria-label="The library in numbers" data-reveal className="pb-16">
        <Counters items={counters} />
      </section>

      <section aria-labelledby="library-title" data-reveal className="pb-32">
        <h2 id="library-title" className="sr-only">
          Search the library
        </h2>
        <GuideSearch guides={guides} />
      </section>
    </main>
  );
}
