import Link from "next/link";
import { LIBRARY, recentGenerated, summarise } from "@/lib/guides";
import { DIFFICULTY } from "@/components/difficulty";
import { EvidenceLegend } from "@/components/evidence";
import { GuideSearch } from "@/components/guide-search";
import { TextReveal } from "@/components/ui/text-reveal";
import { PaletteButton } from "@/components/ui/command-palette";
import { CopyButton } from "@/components/ui/copy-button";
import { Clearance, type ClearanceProvider } from "@/components/home/clearance";
import { Permissions, type Permission, type PermissionTier } from "@/components/home/permissions";
import { Marquee, type MarqueeItem } from "@/components/home/marquee";
import { Counters, type Counter } from "@/components/home/counters";
import { TypingSearch } from "@/components/home/typing-search";
import { AgentBento } from "@/components/home/agent-bento";
import { Magnetic } from "@/components/ui/magnetic";
import { PRICES, SIGNUP_CREDITS } from "@/lib/credits";
import { formatRange } from "@/lib/format";
import { SITE_URL } from "@/lib/site";

export const revalidate = 60;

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

const OWNER = {
  human: { who: "You", tag: "bg-accent-soft text-person" },
  agent: { who: "AI can draft it", tag: "bg-cool-soft text-cool" },
  wait: { who: "Google reviews", tag: "border border-line text-muted" },
} as const;

const MCP = `claude mcp add --transport http oauth-pilot ${SITE_URL}/api/mcp`;

const bySlug = (slug: string) => LIBRARY.find((g) => g.app.slug === slug);

export default async function Home() {
  const guides = [...LIBRARY, ...(await recentGenerated())].map(summarise);
  const checked = LIBRARY.filter((g) => g.verification.status === "human-verified").length;

  const providers: ClearanceProvider[] = HERO.flatMap(([slug, label]) => {
    const g = bySlug(slug);
    if (!g) return [];
    const v = g.verdict;
    return [{ slug, label, dev: v.timeToDev.range, prod: v.timeToProd.range, devHours: v.timeToDev.hours, prodHours: v.timeToProd.hours, waitingOn: v.timeToProd.waitingOn }];
  });

  // Google's own tiers, in order: basic, non-sensitive, sensitive, restricted.
  const google = bySlug("google")!;
  const tones: PermissionTier["tone"][] = ["ok", "ok", "person", "bad"];
  const tiers: PermissionTier[] = google.scopeTiers.slice(0, 4).map((t, i) => ({ name: t.tier.replace(/ \(.*\)$/, "").replace("Basic sign-in", "Basic").replace(" API scopes", ""), time: t.time.replace(/\s*\(.*\)$/, "").replace(/\s+incl\..*$/, ""), impact: t.impact, tone: tones[i] }));
  const permissions: Permission[] = [
    { id: "openid email profile", label: "See name and email", tier: 0 },
    { id: "drive.file", label: "Files the user opens with your app", tier: 1 },
    { id: "gmail.send", label: "Send email for the user", tier: 2 },
    { id: "calendar.events", label: "Edit calendar events", tier: 2 },
    { id: "gmail.readonly", label: "Read the user’s email", tier: 3 },
  ];
  const steps = [7, 10, 12, 13, 14, 15].map((n) => ({ n, ...google.steps[n - 1] }));

  // Every library provider for the marquee, best known first, dealt alternately into the two rows
  // so each row mixes easy and hard providers.
  // Ties (most of the long tail) are broken by a stable hash of the slug, not by difficulty.
  const mix = (slug: string) => [...slug].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 9973, 7);
  const known = [...guides.slice(0, LIBRARY.length)].sort((a, b) => b.popularity - a.popularity || mix(a.slug) - mix(b.slug));
  const dealt = [...known.filter((_, i) => i % 2 === 0), ...known.filter((_, i) => i % 2 === 1)];
  const marquee: MarqueeItem[] = dealt.map((g) => ({ slug: g.slug, name: g.name, prod: g.prod, difficulty: g.difficulty }));
  // Counted from the library on the server, so the real numbers are in the HTML.
  const counters: Counter[] = [
    { value: LIBRARY.length, label: "providers in the library" },
    { value: LIBRARY.reduce((n, g) => n + g.sources.length, 0), label: "official sources cited" },
    { value: LIBRARY.reduce((n, g) => n + g.steps.length, 0), label: "setup steps, each with who does it" },
    { value: LIBRARY.filter((g) => g.scopeTiers.some((t) => t.reviewRequired)).length, label: "make you pass a review for some permissions" },
  ];

  return (
    <main>
      <section className="mx-auto max-w-[1360px] px-5 sm:px-8 grid items-center gap-12 pt-14 pb-28 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16 lg:pt-20">
        <div className="flex flex-col gap-6">
          <TextReveal as="h1" text="Works for you today. Everyone else waits." className="max-w-[11ch] text-[clamp(2.75rem,5.4vw,4.75rem)] leading-[1.03]" />
          <p className="max-w-[40ch] text-xl leading-normal text-ink-2">See the real approval wait, then let AI draft the paperwork.</p>
          <div className="mt-1 flex flex-wrap gap-3">
            <Magnetic>
              <PaletteButton className="btn btn-primary">Find your provider</PaletteButton>
            </Magnetic>
            <Link href="/use" className="btn">
              Use it in your editor
            </Link>
          </div>
          <TypingSearch label={`Search ${LIBRARY.length} providers`} />
          <p className="text-sm text-muted">Free, no account needed. Every claim links its source.</p>
        </div>
        <Clearance providers={providers} />
      </section>

      <section aria-labelledby="drift-title" data-reveal className="pb-20">
        <h2 id="drift-title" className="sr-only">
          Every provider in the library
        </h2>
        <Marquee items={marquee} />
      </section>

      <section aria-label="The library in numbers" data-reveal className="mx-auto max-w-[1360px] px-5 pb-32 sm:px-8">
        <Counters items={counters} />
      </section>

      <section id="guides" aria-labelledby="guides-title" data-reveal className="mx-auto max-w-[1360px] px-5 sm:px-8 scroll-mt-6 pb-32">
        <div className="flex max-w-[720px] flex-col gap-4">
          <h2 id="guides-title" className="text-[clamp(2.25rem,3.4vw,3rem)] leading-[1.04]">
            {guides.length} providers, ranked by the wait
          </h2>
          <p className="max-w-[60ch] text-muted">Search by name or category. Anything missing goes to the live agent, which researches it in about two minutes.</p>
        </div>
        <div className="mt-10">
          <GuideSearch guides={guides} />
        </div>
      </section>

      <section aria-labelledby="perm-title" data-reveal className="mx-auto max-w-[1360px] px-5 sm:px-8 pb-32">
        <div className="flex max-w-[720px] flex-col gap-4">
          <h2 id="perm-title" className="text-[clamp(2.25rem,3.4vw,3rem)] leading-[1.04]">
            The permissions you ask for set the wait
          </h2>
          <p className="max-w-[60ch] text-muted">Tick what your app needs. Google&rsquo;s tiers decide which review you face.</p>
        </div>
        <div className="mt-10">
          <Permissions tiers={tiers} permissions={permissions} initial={["openid email profile", "gmail.send"]} />
        </div>
      </section>

      <section aria-labelledby="agent-title" data-reveal className="mx-auto max-w-[1360px] px-5 sm:px-8 pb-32">
        <div className="flex max-w-[720px] flex-col gap-4">
          <h2 id="agent-title" className="text-[clamp(2.25rem,3.4vw,3rem)] leading-[1.04]">
            What the agent does
          </h2>
          <p className="max-w-[60ch] text-muted">The reading, checking and drafting between you and an approved app. You still press submit.</p>
        </div>
        <div className="mt-10">
          <AgentBento prices={{ ...PRICES, signup: SIGNUP_CREDITS }} />
        </div>
      </section>

      <section aria-labelledby="steps-title" data-reveal className="mx-auto max-w-[1360px] px-5 sm:px-8 pb-40">
        <div className="flex max-w-[720px] flex-col gap-4">
          <h2 id="steps-title" className="text-[clamp(2.25rem,3.4vw,3rem)] leading-[1.04]">
            Every step says who does it
          </h2>
          <p className="max-w-[60ch] text-muted">From the Google guide. Steps AI can do have a button that drafts them for you.</p>
        </div>
        <div className="panels mt-10">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse">
              <thead>
                <tr className="text-left text-[0.9375rem] text-muted">
                  <th scope="col" className="w-16 px-6 py-4 font-medium">
                    Step
                  </th>
                  <th scope="col" className="px-6 py-4 font-medium">
                    What
                  </th>
                  <th scope="col" className="px-6 py-4 font-medium">
                    Who
                  </th>
                  <th scope="col" className="px-6 py-4 text-right font-medium">
                    Takes
                  </th>
                </tr>
              </thead>
              <tbody>
                {steps.map((s) => (
                  <tr key={s.n} className="sweep border-t border-line">
                    <td className="measured px-6 py-4 text-muted">{s.n}</td>
                    <td className="px-6 py-4">{s.title}</td>
                    <td className="px-6 py-4">
                      <span className={`rounded-[4px] px-2 py-1 text-sm font-medium whitespace-nowrap ${OWNER[s.owner].tag}`}>{OWNER[s.owner].who}</span>
                    </td>
                    <td className="measured px-6 py-4 text-right text-sm whitespace-nowrap text-ink-2">{s.duration ? formatRange(s.duration) : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-4">
            <p className="text-[0.9375rem] text-muted">{steps.length} of Google&rsquo;s {google.steps.length} steps</p>
            <Link href="/guides/google" className="btn">
              Open the full Google guide
            </Link>
          </div>
        </div>
      </section>

      <section aria-labelledby="editor-title" data-reveal className="bg-faint px-5 py-28 sm:px-8">
        <div className="mx-auto grid max-w-[1360px] items-center gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
          <div className="flex flex-col gap-4">
            <h2 id="editor-title" className="text-[clamp(2.25rem,3.4vw,3rem)] leading-[1.04]">
              Ask from your editor
            </h2>
            <p className="max-w-[46ch] text-muted">The same guides in Claude Code, Cursor and any MCP client, and in Slack. No sign-in needed.</p>
          </div>
          <div className="flex flex-col gap-3">
            <p className="text-[0.9375rem] text-muted">Add it to Claude Code</p>
            <div className="flex items-stretch gap-2">
              <pre className="measured min-w-0 flex-1 overflow-x-auto rounded-[var(--radius-pill)] border border-line bg-surface px-5 py-3.5 text-sm leading-relaxed">{MCP}</pre>
              <CopyButton text={MCP} />
            </div>
            <Link href="/use" className="self-start text-[0.9375rem] underline decoration-line-2 underline-offset-4 hover:text-person">
              Setup for Cursor, VS Code, Claude and Slack
            </Link>
          </div>
        </div>
      </section>

      <section id="how" aria-labelledby="how-title" data-reveal className="mx-auto max-w-[1360px] px-5 sm:px-8 grid scroll-mt-6 gap-12 py-32 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
        <div className="flex flex-col gap-4">
          <h2 id="how-title" className="text-[clamp(2.25rem,3.4vw,3rem)] leading-[1.04]">
            Every claim says how we know
          </h2>
          <p className="max-w-[46ch] text-muted">Provider rules change often, and a wrong guide costs weeks. So each claim carries a label and its sources.</p>
          <dl className="mt-4 flex flex-col gap-3 text-[0.9375rem]">
            {checked > 0 && (
              <div>
                <dt className="font-medium text-ok">Checked by a person ({checked})</dt>
                <dd className="text-muted">Researched by agents, fact-checked by a second agent, then reviewed and tried by a person.</dd>
              </div>
            )}
            <div>
              <dt className="font-medium">Agent-researched ({LIBRARY.length - checked})</dt>
              <dd className="text-muted">From official docs, with cited sources and checked links. Not yet reviewed by a person.</dd>
            </div>
          </dl>
        </div>
        <div className="flex flex-col gap-10">
          <EvidenceLegend />
          <dl className="grid gap-4 text-[0.9375rem] sm:grid-cols-2">
            {Object.values(DIFFICULTY).map((d) => (
              <div key={d.label} className="flex items-start gap-3">
                <dt className={`rounded-[4px] px-2 py-0.5 text-sm font-medium ${d.badge}`}>{d.label}</dt>
                <dd className="pt-0.5 text-muted">{d.meaning}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
    </main>
  );
}
