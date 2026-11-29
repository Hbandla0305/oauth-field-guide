import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Cadence, CreditTable, FaqList, PlanGrid, SectionHead, TeamRow } from "@/components/pricing/parts";
import type { CreditPrice, Faq, Plan, TeamLine } from "@/components/pricing/types";

/*
  OWNER CONFIG. Everything the pricing page shows comes from here.
  - Set `enabled` on each plan to choose what renders. Only enabled plans appear.
  - Replace every [PRICE] and [N] with a real value. Anything left in [BRACKETS] shows as a dashed slot.
  - The page is hidden until PRICING_VISIBLE=true, and stays out of search until PRICING_INDEXABLE=true.
  See docs/PRICING.md.
*/
const PLANS: Plan[] = [
  {
    id: "free",
    enabled: true,
    name: "Free",
    price: "5 credits",
    cadence: "Trial credits when you sign in. Guides need no account.",
    billing: "free",
    ai: "Runs on our AI keys, paid with credits",
    summary: "Read every guide without an account. Sign in with email, Google or GitHub to try the AI actions.",
    includes: ["Every guide, free and unlimited", "5 credits on sign-in", "Questions, drafts and review packs", "Research a new app"],
    action: { kind: "link", label: "Sign in to get 5 credits", href: "/signin?next=/pricing", primary: true },
  },
  {
    id: "own-key",
    enabled: true,
    name: "Your own key",
    price: "0 credits",
    cadence: "Per AI action, once a test call passes",
    billing: "free",
    ai: "Runs on your API key. You pay your provider directly.",
    summary: "Add an OpenAI or Groq key and AI actions stop costing credits. Anthropic, Gemini and OpenRouter keys are coming soon for running the agent.",
    includes: ["OpenAI and Groq today", "Anthropic, Gemini, OpenRouter coming soon", "One test call before the key is used", "Remove the key any time"],
    action: { kind: "link", label: "Add your API key", href: "/account" },
  },
  {
    id: "project-pass",
    enabled: true,
    name: "Project pass",
    featured: true,
    price: "From [PRICE]",
    // One price per provider difficulty tier, matching the difficulty labels on the guides.
    tiers: [
      { label: "Trivial", price: "[PRICE]" },
      { label: "Moderate", price: "[PRICE]" },
      { label: "Hard", price: "[PRICE]" },
      { label: "Gated", price: "[PRICE]" },
    ],
    cadence: "One time, per provider approval, priced by the provider's difficulty",
    billing: "one-time",
    ai: "Runs on our AI keys. No credits used.",
    summary: "One provider approval, from first setup until any user can connect. The agent does the AI work and drafts the paperwork.",
    // PLACEHOLDER LIST: confirm each line against docs/PROJECT_PASS.md before switching the page on.
    includes: [
      "One provider, one app",
      "Agent, paperwork and outreach drafts on our AI",
      "Hosted privacy and terms pages",
      "Status tracking and follow-up reminders",
      "Valid until [DURATION]",
    ],
    action: { kind: "soon", reason: "Checkout isn't open yet. Sign in to use credits in the meantime." },
  },
  {
    id: "credit-pack",
    enabled: true,
    name: "Credit packs",
    price: "[N] credits for [PRICE]",
    cadence: "One-time top-up",
    billing: "one-time",
    ai: "Runs on our AI keys, paid with credits",
    summary: "A small top-up for a few more questions or drafts, when you don't need a whole Project pass.",
    includes: ["[N] credits per pack", "Spend on any AI action", "No expiry", "Adds to your free credits"],
    action: { kind: "soon", reason: "Credit packs aren't on sale yet. Your 5 free credits work now." },
  },
  {
    id: "lifetime",
    // Off by owner decision. Kept so it can be switched on later. AI always runs on the buyer's key.
    enabled: false,
    name: "Lifetime",
    price: "[PRICE]",
    cadence: "One time, for good",
    billing: "one-time",
    ai: "AI runs on your own API key only. We never pay for its AI.",
    summary: "The agent and workspace features for every project you run, powered by the key you add. Our AI keys are not included.",
    includes: ["Agent and workspace features", "Every project you run", "Needs your own API key"],
    action: { kind: "soon", reason: "Lifetime isn't on sale yet. Adding your own key already makes AI actions free of credits." },
  },
  {
    id: "pro",
    // Off by owner decision. Kept so it can be switched on later.
    enabled: false,
    name: "Pro",
    price: "[PRICE] / month",
    cadence: "Billed monthly, cancel any time",
    billing: "monthly",
    ai: "Runs on our AI keys. No credits used.",
    summary: "For people working on several provider approvals at once, without managing a key.",
    includes: ["Agent help across all your projects", "Drafts, review packs and research", "Fair use limit of [N] AI actions a month"],
    action: { kind: "soon", reason: "Pro isn't on sale yet." },
  },
];

const TEAM: TeamLine = {
  enabled: true,
  name: "Team",
  text: "Several people, several providers, one invoice.",
  label: "Talk to us",
  href: "mailto:oauthpilot@gmail.com?subject=OAuth%20Pilot%20for%20teams",
};

const CREDIT_PRICES: CreditPrice[] = [
  { action: "Ask a question", detail: "An answer from one guide, with its sources.", credits: 1 },
  { action: "Draft", detail: "A scope justification, a privacy policy section or a reply to a reviewer.", credits: 1 },
  { action: "Review pack", detail: "Everything a provider review asks for, drafted together.", credits: 3 },
  { action: "Research a new app", detail: "The agent researches an app that isn't in the library and saves the guide for everyone.", credits: 3 },
];

const FAQ: Faq[] = [
  {
    q: "What is a credit?",
    a: "A credit pays for one small AI action that runs on our keys. A question or a draft is 1 credit; a review pack or researching a new app is 3. Reading guides never uses credits, and with your own API key AI actions use none.",
  },
  {
    q: "Do unused credits expire?",
    a: "[OWNER: decide credit expiry before showing this page. Suggested answer: free and bought credits do not expire.]",
  },
  {
    q: "What happens to my API key?",
    a: "We make one small test call to check it works, then use it only for the AI actions you ask for. You can remove it from your account at any time, and it stops being used straight away. [OWNER: confirm storage and encryption wording against the account code before showing.]",
  },
  {
    q: "Can I cancel?",
    a: "One-time purchases don't renew, so there is nothing to cancel. If a monthly plan is offered, you can cancel it from your account and keep it until the end of the month you paid for.",
  },
  {
    q: "Are the guides really free?",
    a: "Yes. Every guide, with its steps, timelines and evidence, is free to read with no account, on the website, in your editor and in Slack.",
  },
];

// Read at request time so the flags work on `next start` without a rebuild.
export const dynamic = "force-dynamic";

export function generateMetadata(): Metadata {
  return {
    title: "Pricing",
    description: "Guides are free. AI actions run on credits, on your own API key, or on a paid plan.",
    alternates: { canonical: "/pricing" },
    robots: process.env.PRICING_INDEXABLE === "true" ? { index: true, follow: true } : { index: false, follow: false },
  };
}

export default function PricingPage() {
  if (process.env.PRICING_VISIBLE !== "true") notFound();

  const plans = PLANS.filter((p) => p.enabled);

  return (
    <main className="mx-auto max-w-[1360px] px-5 sm:px-8">
      <section className="flex flex-col gap-6 pt-14 pb-16 lg:pt-20">
        <h1 className="max-w-[18ch] text-[clamp(2.5rem,5vw,4.25rem)] leading-[1.04]">Pay for the AI, not the guides</h1>
        <p className="max-w-[56ch] text-xl leading-normal text-ink-2">
          Guides are free for everyone, with no account. AI actions run on free credits, on your own API key, or on a paid plan.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link href="/signin?next=/pricing" className="btn btn-primary">
            Sign in to get 5 credits
          </Link>
          <Link href="/account" className="btn">
            Add your API key
          </Link>
        </div>
      </section>

      <section aria-labelledby="plans-title" className="pb-24">
        <h2 id="plans-title" className="sr-only">
          Plans
        </h2>
        <PlanGrid plans={plans} />
        {TEAM.enabled && <TeamRow team={TEAM} />}
      </section>

      <section aria-labelledby="cadence-title" className="pb-24">
        <SectionHead id="cadence-title" title="What you pay, and how often" />
        <div className="mt-8">
          <Cadence plans={plans} />
        </div>
      </section>

      <section aria-labelledby="credits-title" className="pb-24">
        <SectionHead id="credits-title" title="What a credit buys">
          Each AI action has a fixed price in credits, shown before it runs. With your own API key the same actions cost nothing.
        </SectionHead>
        <div className="mt-8">
          <CreditTable prices={CREDIT_PRICES} />
        </div>
      </section>

      <section aria-labelledby="faq-title" className="grid gap-8 border-t border-line pt-16 pb-32 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
        <h2 id="faq-title" className="text-[clamp(1.75rem,2.6vw,2.25rem)] leading-[1.06]">
          Questions
        </h2>
        <FaqList items={FAQ} />
      </section>
    </main>
  );
}
