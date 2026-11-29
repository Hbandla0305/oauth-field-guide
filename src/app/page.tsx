import Link from "next/link";
import type { CSSProperties } from "react";
import { LIBRARY, summarise } from "@/lib/guides";
import { TextReveal } from "@/components/ui/text-reveal";
import { PaletteButton } from "@/components/ui/command-palette";
import { Clearance, type ClearanceProvider } from "@/components/home/clearance";
import { Marquee, type MarqueeItem } from "@/components/home/marquee";
import { TypingSearch } from "@/components/home/typing-search";
import { Magnetic } from "@/components/ui/magnetic";
import { SignupLink } from "@/components/account-menu";
import { SIGNUP_HREF } from "@/components/site/nav";
import { PLANS } from "@/app/pricing/config";
import { PRICES, SIGNUP_CREDITS } from "@/lib/credits";

// Title and description come from the layout; resolved against metadataBase.
export const metadata = { alternates: { canonical: "/" } };

// The providers the hero can switch between, with a short label for the chip.
const HERO: [slug: string, label: string][] = [
  ["google", "Google"],
  ["slack", "Slack"],
  ["linkedin", "LinkedIn"],
  ["hubspot", "HubSpot"],
  ["github", "GitHub"],
];

const H2 = "text-[clamp(2.25rem,3.4vw,3rem)] leading-[1.04]";

const bySlug = (slug: string) => LIBRARY.find((g) => g.app.slug === slug);

// What the agent does, as a static outline of one run. Who does each line is the point.
const AGENT_RUN: { who: "agent" | "you"; text: string }[] = [
  { who: "agent", text: "Reads Google’s policy for the scopes you picked" },
  { who: "agent", text: "Checks your redirect URIs and consent screen" },
  { who: "agent", text: "Drafts the scope justification and demo script" },
  { who: "you", text: "Reads it over and presses submit" },
];

export default function Home() {
  const library = LIBRARY.map(summarise);

  const providers: ClearanceProvider[] = HERO.flatMap(([slug, label]) => {
    const g = bySlug(slug);
    if (!g) return [];
    const v = g.verdict;
    return [{ slug, label, dev: v.timeToDev.range, prod: v.timeToProd.range, devHours: v.timeToDev.hours, prodHours: v.timeToProd.hours, waitingOn: v.timeToProd.waitingOn }];
  });

  // The strictest Google tier, as the example of a wait that only shows up for other users.
  const google = bySlug("google")!;
  const restricted = google.scopeTiers.find((t) => /restricted/i.test(t.tier)) ?? google.scopeTiers.at(-1)!;
  const restrictedTime = restricted.time.replace(/\s*\(.*\)$/, "").replace(/\s+incl\..*$/, "");

  // Every library provider for the marquee, best known first, dealt alternately into the two rows
  // so each row mixes easy and hard providers.
  // Ties (most of the long tail) are broken by a stable hash of the slug, not by difficulty.
  const mix = (slug: string) => [...slug].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 9973, 7);
  const known = [...library].sort((a, b) => b.popularity - a.popularity || mix(a.slug) - mix(b.slug));
  const dealt = [...known.filter((_, i) => i % 2 === 0), ...known.filter((_, i) => i % 2 === 1)];
  const marquee: MarqueeItem[] = dealt.map((g) => ({ slug: g.slug, name: g.name, prod: g.prod, difficulty: g.difficulty }));

  const VALUES = [
    {
      title: "See the real wait",
      body: "Your own login works today. The wait is for everyone else, and every guide shows it.",
      reading: (
        <>
          Google, restricted scopes <span className="text-muted">→</span> <span className="text-ink">{restrictedTime}</span>
        </>
      ),
      href: "/guides",
      cta: `Browse ${LIBRARY.length} guides`,
    },
    {
      title: "The agent does the paperwork",
      body: "Scope justifications, policy sections and review packs, drafted from the provider’s own rules.",
      reading: (
        <>
          Review pack <span className="text-muted">→</span> <span className="text-cool">{PRICES.pack} credits</span>
        </>
      ),
      href: "/how-it-works#agent",
      cta: "What it drafts",
    },
    {
      title: "Works in your editor",
      body: "Ask from Claude Code, Cursor, VS Code or Slack. Same guides, no sign-in.",
      reading: (
        <>
          claude mcp add <span className="text-muted">oauth-pilot</span>
        </>
      ),
      href: "/use",
      cta: "Set it up",
    },
  ];

  const teaser = ["free", "own-key", "project-pass"].map((id) => PLANS.find((p) => p.id === id)!).filter(Boolean);

  return (
    <main>
      <section className="mx-auto grid max-w-[1360px] items-center gap-12 px-5 pt-14 pb-24 sm:px-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16 lg:pt-20">
        <div className="flex flex-col gap-6">
          <TextReveal as="h1" text="Works for you today. Everyone else waits." className="max-w-[11ch] text-[clamp(2.75rem,5.4vw,4.75rem)] leading-[1.03]" />
          <p className="max-w-[40ch] text-xl leading-normal text-ink-2">See the real approval wait, then let AI draft the paperwork.</p>
          <div className="mt-1 flex flex-wrap gap-3">
            <Magnetic>
              <PaletteButton className="btn btn-primary">Find your provider</PaletteButton>
            </Magnetic>
            <Link href="/how-it-works" className="btn">
              How it works
            </Link>
          </div>
          <TypingSearch label={`Search ${LIBRARY.length} providers`} />
          <p className="text-sm text-muted">Free, no account needed. Every claim links its source.</p>
        </div>
        <Clearance providers={providers} />
      </section>

      <section aria-label="What you get" data-reveal className="mx-auto max-w-[1360px] px-5 pb-28 sm:px-8">
        <ul className="panels md:grid-cols-3">
          {VALUES.map((v, i) => (
            <li key={v.title} data-reveal-item style={{ "--i": i } as CSSProperties}>
              <Link href={v.href} className="sweep group flex h-full flex-col gap-5 p-6 sm:p-7">
                <h2 className="text-[1.5rem] leading-tight">{v.title}</h2>
                <p className="max-w-[40ch] text-ink-2">{v.body}</p>
                <p className="measured mt-auto truncate border-t border-line pt-4 text-sm text-ink-2">{v.reading}</p>
                <span className="inline-flex items-center gap-1.5 text-[0.9375rem] font-medium text-ink">
                  {v.cta}
                  <span aria-hidden className="transition-transform duration-200 group-hover:translate-x-0.5">
                    →
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="agent-title" data-reveal className="mx-auto grid max-w-[1360px] items-center gap-10 px-5 pb-28 sm:px-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
        <div className="flex flex-col gap-4">
          <h2 id="agent-title" className={H2}>
            Meet the agent
          </h2>
          <p className="max-w-[46ch] text-muted">It does the reading, checking and drafting between your first login and an approved app. You still press submit.</p>
          <Link href="/agent" className="btn mt-2 self-start">
            See the agent at work
          </Link>
        </div>
        {/* AgentBlocksCompact goes here */}
        <Link href="/agent" aria-label="See the agent at work" className="panels group block transition-colors">
          <ol className="flex flex-col">
            {AGENT_RUN.map((s, i) => (
              <li key={s.text} data-reveal-item style={{ "--i": i } as CSSProperties} className="sweep flex items-center gap-4 border-t border-line px-6 py-4 first:border-t-0">
                <span className="measured w-6 shrink-0 text-sm text-muted">{String(i + 1).padStart(2, "0")}</span>
                <span className="min-w-0 flex-1">{s.text}</span>
                <span className={`shrink-0 rounded-[4px] px-2 py-1 text-sm font-medium ${s.who === "you" ? "bg-accent-soft text-person" : "bg-cool-soft text-cool"}`}>{s.who === "you" ? "You" : "Agent"}</span>
              </li>
            ))}
          </ol>
        </Link>
      </section>

      <section aria-labelledby="drift-title" data-reveal className="pb-28">
        <div className="mx-auto mb-8 flex max-w-[1360px] flex-wrap items-end justify-between gap-4 px-5 sm:px-8">
          <h2 id="drift-title" className={H2}>
            {LIBRARY.length} providers, one honest wait each
          </h2>
          <Link href="/guides" className="text-[0.9375rem] underline decoration-line-2 underline-offset-4 hover:text-person">
            Search and filter the library
          </Link>
        </div>
        <Marquee items={marquee} />
      </section>

      <section aria-labelledby="price-title" data-reveal className="mx-auto max-w-[1360px] px-5 pb-28 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex max-w-[720px] flex-col gap-4">
            <h2 id="price-title" className={H2}>
              Guides are free. AI is cheap.
            </h2>
            <p className="max-w-[60ch] text-muted">Pay only for AI that runs on our keys, or bring your own and pay nothing.</p>
          </div>
          <Link href="/pricing" className="text-[0.9375rem] underline decoration-line-2 underline-offset-4 hover:text-person">
            Full pricing and credit packs
          </Link>
        </div>
        <ul className="panels mt-10 md:grid-cols-3">
          {teaser.map((p, i) => (
            <li key={p.id} data-reveal-item style={{ "--i": i } as CSSProperties}>
              <Link href="/pricing" className="sweep flex h-full flex-col gap-3 p-6 sm:p-7">
                <span className="flex items-baseline justify-between gap-3">
                  <span className="text-[1.25rem] font-medium">{p.name}</span>
                  {p.featured && <span className="text-sm font-medium text-person">Main plan</span>}
                </span>
                <span className="flex flex-wrap items-baseline gap-x-2">
                  <span className="measured text-[2rem] leading-none tracking-[-0.03em]">{p.price}</span>
                  {p.unit && <span className="text-[0.9375rem] text-ink-2">{p.unit}</span>}
                </span>
                <span className="text-[0.9375rem] text-muted">{p.summary}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="start-title" data-reveal className="bg-faint py-24">
        <div className="mx-auto flex max-w-[1360px] flex-col px-5 sm:px-8 items-start gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex flex-col gap-4">
            <h2 id="start-title" className={H2}>
              Start with {SIGNUP_CREDITS} free credits
            </h2>
            <p className="max-w-[52ch] text-muted">Every guide stays free without an account. Sign in and the agent drafts your first review paperwork on us.</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <SignupLink href={SIGNUP_HREF} className="btn btn-primary">
              Get {SIGNUP_CREDITS} free credits
            </SignupLink>
            <PaletteButton className="btn">Find your provider</PaletteButton>
          </div>
        </div>
      </section>
    </main>
  );
}
