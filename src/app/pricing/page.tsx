import type { Metadata } from "next";
import Link from "next/link";
import { Cadence, CreditTable, FaqList, PackGrid, PlanGrid, SectionHead, TeamRow } from "@/components/pricing/parts";
import { WaitlistProvider } from "@/components/pricing/waitlist";
import { CREDIT_PACKS, CREDIT_PRICES, FAQ, PLANS, PROJECT_PASS_USD, TEAM, packName, perCredit, savingPercent } from "./config";
import { SIGNUP_CREDITS } from "@/lib/credits";

// Everything on this page comes from ./config.ts. See docs/PRICING.md.

export const metadata: Metadata = {
  title: "Pricing",
  description: `Guides are free. AI actions run on ${SIGNUP_CREDITS} free credits, on your own OpenAI, Claude or Groq key, or on a $${PROJECT_PASS_USD} Project pass per provider approval. Credit packs from $5, never expiring.`,
  alternates: { canonical: "/pricing" },
  robots: { index: true, follow: true },
};

export default function PricingPage() {
  const plans = PLANS.filter((p) => p.enabled);

  return (
    <WaitlistProvider>
      <main className="mx-auto max-w-[1360px] px-5 sm:px-8">
        <section className="flex flex-col gap-6 pt-14 pb-16 lg:pt-20">
          <h1 className="max-w-[18ch] text-[clamp(2.5rem,5vw,4.25rem)] leading-[1.04]">Pay for the AI, not the guides</h1>
          <p className="max-w-[56ch] text-xl leading-normal text-ink-2">Guides are free for everyone, with no account. AI actions run on free credits, on your own OpenAI, Claude or Groq key, or on a Project pass.</p>
          <div className="flex flex-wrap gap-3">
            <Link href="/signin?next=/pricing" className="btn btn-primary">
              Sign in to get {SIGNUP_CREDITS} credits
            </Link>
            <Link href="/account" className="btn">
              Add your API key
            </Link>
          </div>
        </section>

        <section aria-labelledby="plans-title" data-reveal className="pb-24">
          <h2 id="plans-title" className="sr-only">
            Plans
          </h2>
          <PlanGrid plans={plans} />
          {TEAM.enabled && <TeamRow team={TEAM} />}
        </section>

        <section id="credits" aria-labelledby="packs-title" data-reveal className="scroll-mt-24 pb-24">
          <SectionHead id="packs-title" title="Credit packs, cheaper in bulk">
            A one-time top-up when you want a few more questions or drafts. Credits never expire.
          </SectionHead>
          <div className="mt-8">
            <PackGrid packs={CREDIT_PACKS} perCredit={perCredit} saving={savingPercent} packName={packName} />
          </div>
          <p className="mt-4 text-[0.9375rem] text-muted">Checkout isn&rsquo;t open yet. Joining a waitlist records your interest against your account; nothing is charged.</p>
        </section>

        <section aria-labelledby="credits-title" data-reveal className="pb-24">
          <SectionHead id="credits-title" title="What a credit buys">
            Each AI action has a fixed price in credits, shown before it runs. With your own OpenAI, Claude or Groq key the same actions cost nothing.
          </SectionHead>
          <div className="mt-8">
            <CreditTable prices={CREDIT_PRICES} />
          </div>
        </section>

        <section aria-labelledby="cadence-title" data-reveal className="pb-24">
          <SectionHead id="cadence-title" title="What you pay, and how often" />
          <div className="mt-8">
            <Cadence plans={[...plans, { name: "Credit packs", billing: "one-time" }]} />
          </div>
        </section>

        <section aria-labelledby="faq-title" data-reveal className="grid gap-8 border-t border-line pt-16 pb-32 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
          <h2 id="faq-title" className="text-[clamp(1.75rem,2.6vw,2.25rem)] leading-[1.06]">
            Questions
          </h2>
          <FaqList items={FAQ} />
        </section>
      </main>
    </WaitlistProvider>
  );
}
