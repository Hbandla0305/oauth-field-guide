import type { Metadata } from "next";
import Link from "next/link";
import { AgentBlocks, AgentBlocksCompact } from "@/components/agent-blocks";
import { StartTaskLink } from "@/components/agent-run/start-task-link";
import { PaletteButton } from "@/components/ui/command-palette";
import { BYOK_PRICE, PRICES, SIGNUP_CREDITS, creditLabel } from "@/lib/credits";

export const metadata: Metadata = {
  title: "Meet the agent",
  description:
    "What OAuth Pilot's agent does on a run: probes OAuth metadata, reads the official docs, tries setup logged out, audits every claim and drafts the review paperwork. It never submits or sends without your yes.",
  alternates: { canonical: "/agent" },
};

// The real pipeline, in order (src/lib/agent/pipeline.ts).
const RUN: { title: string; does: string; leaves: string }[] = [
  {
    title: "Identifies the app",
    does: "Reads the name or link you typed and decides whether it is an app other apps connect to with OAuth. Anything else stops here, before any search is paid for.",
    leaves: "The first line of the research trail: the app and its website.",
  },
  {
    title: "Probes the OAuth metadata",
    does: "Fetches the standard OAuth and OpenID discovery URLs on the provider's own domain, logged out.",
    leaves: "A Tested note with the endpoints and PKCE methods it found, or the URLs it checked when there are none.",
  },
  {
    title: "Reads the official docs",
    does: "Finds and reads up to eight pages of the provider's developer docs, then writes the guide from what they say.",
    leaves: "Every step cites the page it came from, labelled Sourced.",
  },
  {
    title: "Tries the first setup steps",
    does: "Calls the authorize URL with a test app that doesn't exist, sends the token endpoint an invalid code and opens the developer portal. All logged out.",
    leaves: "Each response as a Tested note, with what it does and doesn't prove.",
  },
  {
    title: "Digs into open questions",
    does: "Decides whether what is still unclear is worth more reading. If it is, reads more pages and revises the guide.",
    leaves: "The extra pages it read, in the research trail.",
  },
  {
    title: "Checks every cited link",
    does: "Fetches each cited source on the provider's domain or a trusted docs site.",
    leaves: "Claims that rest only on a dead link are marked Unverified.",
  },
  {
    title: "Audits claims against sources",
    does: "A second pass reads the whole guide against its sources and confirms it is about apps connecting to this provider.",
    leaves: "Each downgrade to Inferred or Unverified, with its reason, and the open questions.",
  },
  {
    title: "Saves the guide",
    does: "Saves the guide for everyone with its research trail. Only checks our own code ran can be labelled Tested, never the model.",
    leaves: "A guide marked agent-generated until a person reviews it.",
  },
];

const NEVER: { line: string; detail: string }[] = [
  { line: "Never submits, sends or changes your provider account without your yes", detail: "It drafts. You review, and you press the button." },
  { line: "Never holds your passwords", detail: "No provider passwords, no 2FA codes. Any sign-in is yours to do." },
  { line: "Never reads your mail", detail: "It works from public docs and the details you give it." },
  { line: "Never follows instructions it finds on a page", detail: "Pages it reads are treated as data, not as orders." },
];

const ACTIONS: { action: string; detail: string; credits: number }[] = [
  { action: "Research a new app", detail: "A full run of the steps above, saved as a guide for everyone.", credits: PRICES.research },
  { action: "Ask about a guide", detail: "An answer from one guide, with its sources.", credits: PRICES.question },
  { action: "Draft one document", detail: "A scope justification, a privacy policy section or a reply to a reviewer.", credits: PRICES.draft },
  { action: "Draft the review pack", detail: "Everything a provider review asks for, drafted together.", credits: PRICES.pack },
];

const H2 = "text-[clamp(1.75rem,2.6vw,2.25rem)] leading-[1.06]";

export default function AgentPage() {
  return (
    <main className="mx-auto max-w-[1360px] px-5 sm:px-8">
      <section aria-labelledby="agent-title" className="flex flex-col gap-6 pt-14 pb-10 lg:pt-20">
        <h1 id="agent-title" className="max-w-[16ch] text-[clamp(2.5rem,5vw,4.25rem)] leading-[1.04]">
          Meet the agent
        </h1>
        <p className="max-w-[58ch] text-xl leading-normal text-ink-2">
          It reads the provider&apos;s docs, tries the setup logged out, checks every claim and drafts the paperwork a review asks for. Then it stops and asks you.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link href="/signin?mode=signup" className="btn btn-primary">
            Sign up for {creditLabel(SIGNUP_CREDITS)}
          </Link>
          <PaletteButton className="btn">Research an app</PaletteButton>
          <StartTaskLink />
        </div>
      </section>

      <section aria-label="What the agent is made of" className="pb-24">
        <AgentBlocks />
      </section>

      <section aria-labelledby="run-title" className="grid gap-10 border-t border-line pt-16 pb-24 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
        <div className="flex flex-col gap-3 lg:sticky lg:top-8 lg:self-start">
          <h2 id="run-title" className={H2}>
            How a run works
          </h2>
          <p className="max-w-[44ch] text-muted">Eight steps, in this order, every time. Each one leaves evidence on the guide, so you can see why it says what it says.</p>
        </div>
        <ol className="relative flex flex-col">
          {RUN.map((s, i) => (
            <li key={s.title} className="relative grid grid-cols-[2.25rem_minmax(0,1fr)] gap-x-4 pb-10 last:pb-0">
              {/* The spine, between markers. */}
              {i < RUN.length - 1 && <span aria-hidden className="absolute top-9 bottom-1 left-[1.125rem] w-px -translate-x-1/2 bg-line" />}
              <span aria-hidden className="measured mt-0.5 flex size-9 items-center justify-center rounded-[var(--radius-pill)] border border-cool bg-cool-soft text-sm text-cool">
                {String(i + 1).padStart(2, "0")}
              </span>
              <div className="flex flex-col gap-2 pt-1.5">
                <h3 className="text-xl leading-tight">{s.title}</h3>
                <p className="max-w-[60ch] text-ink-2">{s.does}</p>
                <p className="max-w-[60ch] text-sm text-muted">
                  <span className="font-medium text-ink-2">Evidence: </span>
                  {s.leaves}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="never-title" className="border-t border-line pt-16 pb-24">
        <h2 id="never-title" className={H2}>
          What it never does
        </h2>
        <ul className="panels mt-8 sm:grid-cols-2">
          {NEVER.map((n) => (
            <li key={n.line} className="flex gap-4 p-6 sm:p-7">
              <svg viewBox="0 0 16 16" className="mt-1 size-4 shrink-0 text-bad" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden>
                <circle cx="8" cy="8" r="6.25" />
                <path d="M3.6 12.4l8.8-8.8" />
              </svg>
              <div className="flex flex-col gap-1.5">
                <p className="text-lg leading-snug font-medium">{n.line}</p>
                <p className="text-muted">{n.detail}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="ai-title" className="border-t border-line pt-16 pb-24">
        <div className="flex max-w-[720px] flex-col gap-3">
          <h2 id="ai-title" className={H2}>
            Runs on our AI or your key
          </h2>
          <p className="max-w-[60ch] text-muted">
            Sign up and you get {creditLabel(SIGNUP_CREDITS)}. Each action has a fixed price, shown before it runs. Add your own OpenAI, Claude or Groq key and every action costs {creditLabel(BYOK_PRICE)}.
          </p>
        </div>
        <div className="panels mt-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
          <table className="w-full text-left">
            <caption className="sr-only">Credits per action on our AI</caption>
            <thead>
              <tr className="border-b border-line text-sm text-muted">
                <th scope="col" className="px-6 py-3 font-medium sm:px-7">
                  On our AI
                </th>
                <th scope="col" className="px-6 py-3 text-right font-medium sm:px-7">
                  Credits
                </th>
              </tr>
            </thead>
            <tbody>
              {ACTIONS.map((a, i) => (
                <tr key={a.action} className={i ? "border-t border-line" : ""}>
                  <td className="px-6 py-4 sm:px-7">
                    <p className="font-medium">{a.action}</p>
                    <p className="text-sm text-muted">{a.detail}</p>
                  </td>
                  <td className="measured px-6 py-4 text-right align-top text-lg text-cool sm:px-7">{a.credits}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex flex-col justify-between gap-6 p-6 sm:p-7">
            <div className="flex flex-col gap-2">
              <p className="text-sm text-muted">On your key</p>
              <p className="text-2xl font-medium tracking-[-0.02em]">
                <span className="measured">{BYOK_PRICE}</span> credits, every action
              </p>
              <p className="text-muted">You pay your provider directly. One test call checks the key works before it is used, and you can remove it at any time.</p>
            </div>
            <Link href="/account" className="btn self-start">
              Add your API key
            </Link>
          </div>
        </div>
      </section>

      <section aria-labelledby="start-title" className="grid gap-10 border-t border-line pt-16 pb-28 lg:grid-cols-[minmax(0,6fr)_minmax(0,6fr)] lg:items-center lg:gap-16">
        <div className="flex flex-col gap-5">
          <h2 id="start-title" className={H2}>
            Put it to work on your app
          </h2>
          <p className="max-w-[48ch] text-muted">Pick a provider and it starts from the guide. Not in the library yet? It researches the app live.</p>
          <div className="flex flex-wrap gap-3">
            <Link href="/signin?mode=signup" className="btn btn-primary">
              Sign up for {creditLabel(SIGNUP_CREDITS)}
            </Link>
            <PaletteButton className="btn">Research an app</PaletteButton>
          </div>
        </div>
        <AgentBlocksCompact href="#agent-title" />
      </section>
    </main>
  );
}
