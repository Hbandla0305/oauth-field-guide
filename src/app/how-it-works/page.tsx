import type { Metadata } from "next";
import Link from "next/link";
import { LIBRARY } from "@/lib/guides";
import { DIFFICULTY } from "@/components/difficulty";
import { EvidenceLegend } from "@/components/evidence";
import { TextReveal } from "@/components/ui/text-reveal";
import { CopyButton } from "@/components/ui/copy-button";
import { Permissions, type Permission, type PermissionTier } from "@/components/home/permissions";
import { AgentBento } from "@/components/home/agent-bento";
import { PRICES, SIGNUP_CREDITS } from "@/lib/credits";
import { formatRange } from "@/lib/format";
import { SITE_URL } from "@/lib/site";

export const metadata: Metadata = {
  title: "How it works",
  description: "Why the permissions you ask for set your OAuth review wait, who does each setup step, what the AI agent drafts for you, and how every claim in a guide is labelled and sourced.",
  alternates: { canonical: "/how-it-works" },
};

const OWNER = {
  human: { who: "You", tag: "bg-accent-soft text-person" },
  agent: { who: "AI can draft it", tag: "bg-cool-soft text-cool" },
  wait: { who: "Google reviews", tag: "border border-line text-muted" },
} as const;

const MCP = `claude mcp add --transport http oauth-pilot ${SITE_URL}/api/mcp`;

const JUMP = [
  { id: "permissions", label: "Permissions set the wait" },
  { id: "steps", label: "Who does each step" },
  { id: "agent", label: "What the agent does" },
  { id: "evidence", label: "How we know" },
  { id: "editor", label: "In your editor" },
];

const H2 = "text-[clamp(2.25rem,3.4vw,3rem)] leading-[1.04]";

export default function HowItWorks() {
  const checked = LIBRARY.filter((g) => g.verification.status === "human-verified").length;
  // Google's own tiers, in order: basic, non-sensitive, sensitive, restricted.
  const google = LIBRARY.find((g) => g.app.slug === "google")!;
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

  return (
    <main>
      <section className="mx-auto flex max-w-[1360px] flex-col gap-8 px-5 pt-14 pb-20 sm:px-8 lg:pt-20">
        <TextReveal as="h1" text="Your permissions decide your wait" className="max-w-[14ch] text-[clamp(2.5rem,5vw,4.25rem)] leading-[1.04]" />
        <p className="max-w-[56ch] text-xl leading-normal text-ink-2">What sets an OAuth review, who does each step, what the agent drafts, and how every claim is checked.</p>
        <nav aria-label="On this page" className="flex flex-wrap gap-2">
          {JUMP.map((j) => (
            <a key={j.id} href={`#${j.id}`} className="inline-flex min-h-10 items-center rounded-[var(--radius-pill)] border border-line bg-surface px-3.5 text-[0.9375rem] text-ink-2 transition-colors duration-200 hover:border-line-2 hover:text-ink">
              {j.label}
            </a>
          ))}
        </nav>
      </section>

      <section id="permissions" aria-labelledby="perm-title" data-reveal className="mx-auto max-w-[1360px] scroll-mt-24 px-5 pb-32 sm:px-8">
        <div className="flex max-w-[720px] flex-col gap-4">
          <h2 id="perm-title" className={H2}>
            The permissions you ask for set the wait
          </h2>
          <p className="max-w-[60ch] text-muted">Tick what your app needs. Google&rsquo;s tiers decide which review you face.</p>
        </div>
        <div className="mt-10">
          <Permissions tiers={tiers} permissions={permissions} initial={["openid email profile", "gmail.send"]} />
        </div>
      </section>

      <section id="steps" aria-labelledby="steps-title" data-reveal className="mx-auto max-w-[1360px] scroll-mt-24 px-5 pb-32 sm:px-8">
        <div className="flex max-w-[720px] flex-col gap-4">
          <h2 id="steps-title" className={H2}>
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
            <p className="text-[0.9375rem] text-muted">
              {steps.length} of Google&rsquo;s {google.steps.length} steps
            </p>
            <Link href="/guides/google" className="btn">
              Open the full Google guide
            </Link>
          </div>
        </div>
      </section>

      <section id="agent" aria-labelledby="agent-title" data-reveal className="mx-auto max-w-[1360px] scroll-mt-24 px-5 pb-32 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="flex max-w-[720px] flex-col gap-4">
            <h2 id="agent-title" className={H2}>
              What the agent does
            </h2>
            <p className="max-w-[60ch] text-muted">The reading, checking and drafting between you and an approved app. You still press submit.</p>
          </div>
          <Link href="/agent" className="text-[0.9375rem] underline decoration-line-2 underline-offset-4 hover:text-person">
            Meet the agent
          </Link>
        </div>
        <div className="mt-10">
          <AgentBento prices={{ ...PRICES, signup: SIGNUP_CREDITS }} />
        </div>
      </section>

      <section id="evidence" aria-labelledby="how-title" data-reveal className="mx-auto grid max-w-[1360px] scroll-mt-24 gap-12 px-5 pb-32 sm:px-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
        <div className="flex flex-col gap-4">
          <h2 id="how-title" className={H2}>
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

      <section id="editor" aria-labelledby="editor-title" data-reveal className="scroll-mt-24 bg-faint py-28">
        <div className="mx-auto grid max-w-[1360px] px-5 sm:px-8 items-center gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
          <div className="flex flex-col gap-4">
            <h2 id="editor-title" className={H2}>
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
    </main>
  );
}
