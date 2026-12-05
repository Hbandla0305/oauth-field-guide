"use client";

import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import type { Guide, WaitModel } from "@/lib/guide-schema";
import { DIFFICULTY, DifficultyBadge } from "../difficulty";
import { EvidenceLegend, EvidenceTag, EVIDENCE, type SourceIndex } from "../evidence";
import { InfoTip } from "../info-tip";
import { ShareBar } from "../share-bar";
import { Reading } from "../ui/reading";
import { ChatPanel, type AssistantTask, type CreditCosts, type Working } from "./chat-panel";
import { ResearchTrail } from "./research-trail";
import { JumpTo, OnThisPage } from "./on-this-page";
import { StickyBar } from "./sticky-bar";
import { AiLabel } from "./ai-label";
import { ProgressRing, StepCheck } from "./checklist";
import { GUIDE_MOTION_CSS } from "./guide-motion";
import { ErrorBoundary } from "../error-boundary";
import { WaitRail } from "../ui/wait-rail";
import { safeHref } from "@/lib/request-guard";
import { costLabel } from "@/lib/cost";
import { formatRange } from "@/lib/format";
import { CopyPrompt, PendingReview, buildPrompt } from "./copy-prompt";
import { ComputedVerdict, WaitingOn } from "./wait-estimate";
import { estimateWait, headlineRange } from "@/lib/wait-model";

// Every section is in the page (and in what search engines read); the side list jumps between
// them. Old tab links (/guides/slack#troubleshoot) land on the same ids.
const SECTIONS = [
  { id: "intro", label: "Before you start" },
  { id: "steps", label: "Steps" },
  { id: "permissions", label: "Permissions" },
  { id: "know", label: "Good to know" },
  { id: "troubleshoot", label: "Troubleshoot" },
  { id: "resources", label: "Sources and method" },
] as const;

const BANNER = {
  "human-verified": { cls: "bg-ok-soft text-ok", text: "Checked by a person" },
  "agent-researched": { cls: "border border-line text-ink-2", text: "Agent-researched, not yet reviewed by a person" },
  "agent-generated": { cls: "bg-accent-soft text-person", text: "Written live by an agent, not reviewed by a person" },
} as const;

// "AI can help" means an AI assistant can do the step for you. Amber is you, cool is the machine.
export const OWNER = {
  agent: {
    label: "AI can help",
    cls: "bg-cool-soft text-cool",
    hint: "An AI assistant can do this for you: drafting a privacy policy or scope justification, generating config, or checking endpoints. Use Copy prompt to get a ready-made prompt.",
  },
  human: { label: "You", cls: "bg-accent-soft text-person", hint: "Needs you: signing in, clicking through a console, a decision, verification or payment." },
  wait: { label: "Provider review", cls: "border border-line text-muted", hint: "Nothing to do but wait for the provider." },
} as const;

export function GuideView({
  guide,
  markdown,
  creditCosts = null,
  pending = false,
  waitModel = null,
}: {
  guide: Guide;
  markdown: string;
  creditCosts?: CreditCosts | null;
  pending?: boolean;
  // When present, both waits are computed from it for the tier picked on the page.
  waitModel?: WaitModel | null;
}) {
  const [chatOpen, setChatOpen] = useState(false);
  const [chatTask, setChatTask] = useState<AssistantTask | null>(null);
  // What the assistant is drafting right now; the button that asked for it shimmers "Drafting…".
  const [working, setWorking] = useState<Working | null>(null);
  const doWithAI = (task: AssistantTask) => {
    setChatTask(task);
    setChatOpen(true);
  };
  const sources: SourceIndex = useMemo(() => new Map(guide.sources.map((s, i) => [s.id, { n: i + 1, title: s.title, url: s.url }])), [guide]);
  const v = guide.verdict;
  const firstAgentStep = guide.steps.find((s) => s.owner === "agent");
  const drafting = (title: string) => working?.kind === "draft" && working.title === title;
  const paperwork = () => (firstAgentStep ? doWithAI({ kind: "draft", title: firstAgentStep.title, detail: firstAgentStep.detail }) : setChatOpen(true));
  const paperworkBusy = firstAgentStep ? drafting(firstAgentStep.title) : false;
  const [tier, setTier] = useState(waitModel?.defaultTier ?? "");
  const estimate = useMemo(() => (waitModel ? estimateWait(waitModel, { tier }) : null), [waitModel, tier]);
  const dev = estimate ? headlineRange(estimate.dev) : formatRange(v.timeToDev.range);
  const prod = estimate ? headlineRange(estimate.prod) : formatRange(v.timeToProd.range);
  const verdictFooter = (
    <dl className="grid gap-5 px-6 py-5 text-[0.9375rem] md:col-span-2 md:grid-cols-[1fr_1fr_auto] md:items-start">
      <div>
        <dt className="text-muted">What you wait on</dt>
        <dd className="mt-1 text-ink-2">{waitModel && estimate ? <WaitingOn model={waitModel} estimate={estimate} /> : v.timeToProd.waitingOn}</dd>
      </div>
      <div>
        <dt className="text-muted">Cost</dt>
        <dd className="mt-1 text-ink-2">{costLabel(v.cost)}</dd>
      </div>
      <ShareBar markdown={markdown} filename={`${guide.app.slug}-oauth-guide.md`} />
    </dl>
  );

  const counts: Partial<Record<string, number>> = {
    steps: guide.steps.length,
    permissions: guide.scopeTiers.length,
    know: guide.nuances.length,
    troubleshoot: guide.blockers.length,
  };
  const toc = useMemo(() => SECTIONS.map((s) => ({ ...s, count: counts[s.id] })), [guide]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <MotionConfig reducedMotion="user">
      <PendingReview.Provider value={pending}>
      <style dangerouslySetInnerHTML={{ __html: GUIDE_MOTION_CSS }} />
      <StickyBar watchId="verdict" articleId="guide-article" name={guide.app.name} difficulty={v.difficulty} dev={dev} prod={prod} drafting={paperworkBusy} onPaperwork={paperwork} jump={<JumpTo items={toc} />} />
      <nav aria-label="Breadcrumb" className="text-[0.9375rem] text-muted">
        <Link href="/guides" className="hover:text-ink">
          Guides
        </Link>
        <span aria-hidden className="px-2">/</span>
        <span className="text-ink-2">{guide.app.name}</span>
      </nav>

      {pending && (
        <p role="note" className="mt-6 rounded-[var(--radius-card)] border border-line bg-accent-soft px-5 py-4 text-person">
          Not yet reviewed. Written by the agent from public pages; check every link before you use it.
        </p>
      )}

      <header className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-start">
        <div className="max-w-3xl">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-[clamp(2.25rem,4vw,3.5rem)] leading-[1.04]">{guide.app.name}</h1>
            <span className="inline-flex items-center">
              <DifficultyBadge difficulty={v.difficulty} />
              <InfoTip label="What the difficulty rating means" align="start">
                <span className="block font-medium">{DIFFICULTY[v.difficulty].label}</span>
                {DIFFICULTY[v.difficulty].meaning}. Every app is rated on the same scale: trivial, moderate, hard or gated.
              </InfoTip>
            </span>
          </div>
          <Summary text={v.summary} />
          <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
            <span className={`rounded-[4px] px-2 py-0.5 ${BANNER[guide.verification.status].cls}`}>{BANNER[guide.verification.status].text}</span>
            <span className="text-muted">
              Researched <time className="measured text-ink-2">{guide.verification.lastChecked}</time>
            </span>
            {guide.verification.reviewedOn && (
              <span className="text-muted">
                Reviewed <time className="measured text-ink-2">{guide.verification.reviewedOn}</time>
              </span>
            )}
            <a href="#resources" className="text-ink underline decoration-line-2 underline-offset-4 hover:text-person">
              How it was made
            </a>
          </p>
        </div>
        <div className="flex flex-wrap gap-3 lg:w-64 lg:flex-col">
          <button type="button" className={`btn ${paperworkBusy ? "" : "btn-primary"}`} aria-busy={paperworkBusy} onClick={paperwork}>
            <AiLabel drafting={paperworkBusy}>Have AI do the paperwork</AiLabel>
          </button>
          <button type="button" className="btn" onClick={() => setChatOpen(true)}>
            Ask about this guide
          </button>
        </div>
      </header>

      {/* The verdict's one entrance on load: both readings roll up into place, then the rail fills
          from 15 minutes out to each wait. CSS keyframes, so the numbers are in the server HTML and
          never wait on scripts. When this scrolls off the top, the mini-bar takes over. */}
      {waitModel && estimate ? (
        <ComputedVerdict model={waitModel} estimate={estimate} onTier={setTier} footer={verdictFooter} />
      ) : (
      <section id="verdict" aria-label="How long it takes" className="panels mt-10 md:grid-cols-2">
        <div className="px-6 pt-6 pb-5">
          <p className="flex items-center text-[0.9375rem] text-muted">
            Works for you in dev
            <InfoTip label="How the dev time is estimated" align="start">
              <span className="block font-medium">How we estimated this</span>
              Time to register an app and complete one sign-in with your own account. It covers console setup, not building your integration.
              <EstimateEvidence evidence={v.timeToDev.evidence} />
            </InfoTip>
          </p>
          <p className="measured mt-1 overflow-hidden text-[clamp(2rem,3.4vw,2.75rem)] leading-none tracking-[-0.03em] text-cool">
            <RollIn delay={80}>
              <Reading value={dev} />
            </RollIn>
          </p>
          <p className="mt-3 text-sm text-muted">Signing in with your own account</p>
        </div>
        <div className="px-6 pt-6 pb-5">
          <p className="flex items-center text-[0.9375rem] text-muted">
            Any user can connect
            <InfoTip label="How the any-user time is estimated" align="start">
              <span className="block font-medium">How we estimated this</span>
              {v.timeToProd.assumes} Provider review times vary, so this is a range, not a promise.
              <EstimateEvidence evidence={v.timeToProd.evidence} />
            </InfoTip>
          </p>
          <p className="measured mt-1 overflow-hidden text-[clamp(2.5rem,4.6vw,3.75rem)] leading-none tracking-[-0.04em]">
            <RollIn delay={180}>
              <Reading value={prod} />
            </RollIn>
          </p>
          <p className="mt-3 max-w-[60ch] text-sm text-muted">{v.timeToProd.assumes}</p>
        </div>
        <div className="og-rail px-6 pt-5 pb-4 md:col-span-2">
          <WaitRail dev={v.timeToDev.hours} prod={v.timeToProd.hours} label={`Works for you after ${dev}; any user after ${prod}`} />
        </div>
        {verdictFooter}
      </section>
      )}

      <div className="mt-20 grid gap-12 lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-16">
        <aside className="hidden lg:block">
          {/* Starts below the mini-bar (h-14) so the two never overlap. */}
          <OnThisPage items={toc} top="top-20" />
        </aside>
        <article id="guide-article" className="flex max-w-4xl min-w-0 flex-col gap-28">
          {/* Phones: the side list folds into a "Jump to" menu here (tablets get it in the mini-bar). */}
          <JumpTo items={toc} className="-mb-20 self-start md:hidden" />
          <section id="intro" className="scroll-mt-24">
            <IntroPanel guide={guide} sources={sources} onDo={doWithAI} drafting={drafting} />
          </section>
          <section id="steps" className="scroll-mt-24">
            <StepsPanel guide={guide} sources={sources} onDo={doWithAI} drafting={drafting} />
          </section>
          <section id="permissions" className="scroll-mt-24">
            <PermissionsPanel guide={guide} sources={sources} />
          </section>
          {guide.nuances.length > 0 && (
            <section id="know" className="scroll-mt-24">
              <KnowPanel guide={guide} sources={sources} />
            </section>
          )}
          {guide.blockers.length > 0 && (
            <section id="troubleshoot" className="scroll-mt-24">
              <TroubleshootPanel guide={guide} sources={sources} />
            </section>
          )}
          <section id="resources" className="scroll-mt-24">
            <ResourcesPanel guide={guide} />
          </section>
        </article>
      </div>

      <ErrorBoundary
        fallback={
          chatOpen ? (
            <div role="alert" className="fixed right-4 bottom-4 z-50 max-w-sm rounded-[var(--radius-card)] border border-line bg-surface px-4 py-3 text-sm">
              Chat is unavailable right now. The guide itself is unaffected.
            </div>
          ) : null
        }
      >
        <ChatPanel open={chatOpen} onClose={() => setChatOpen(false)} guide={guide} task={chatTask} onTaskStarted={() => setChatTask(null)} onWorking={setWorking} costs={creditCosts} />
      </ErrorBoundary>
      </PendingReview.Provider>
    </MotionConfig>
  );
}

// Rolls its reading up into place once on load, delayed so the verdict arrives in order.
function RollIn({ delay, children }: { delay: number; children: ReactNode }) {
  return (
    <span className="og-roll" style={{ "--og-d": `${delay}ms` } as CSSProperties}>
      {children}
    </span>
  );
}

// Lead with the verdict: the first sentence is the punchline, the rest is detail.
function Summary({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const match = text.match(/^(.+?[.!?])\s+(?=[A-Z])/);
  const headline = match ? match[1] : text;
  const rest = match ? text.slice(match[0].length) : "";
  return (
    <div className="mt-4 max-w-3xl">
      <p className="text-xl leading-normal text-ink">{headline}</p>
      {rest && (
        <>
          {open && <p className="mt-2 leading-relaxed text-ink-2">{rest}</p>}
          <button type="button" onClick={() => setOpen(!open)} className="mt-1 text-sm font-medium text-muted underline underline-offset-2 hover:text-ink">
            {open ? "Show less" : "Read more"}
          </button>
        </>
      )}
    </div>
  );
}

function EstimateEvidence({ evidence }: { evidence: Guide["verdict"]["timeToDev"]["evidence"] }) {
  return (
    <span className="mt-2 block border-t border-line pt-2">
      Evidence: <span className="font-medium">{EVIDENCE[evidence.label].label}</span>
      {evidence.note && <span className="mt-1 block text-muted">{evidence.note}</span>}
    </span>
  );
}

function OwnerTag({ owner }: { owner: keyof typeof OWNER }) {
  return (
    <span className={`shrink-0 rounded-[4px] px-2 py-0.5 text-xs font-medium whitespace-nowrap ${OWNER[owner].cls}`} title={OWNER[owner].hint}>
      {OWNER[owner].label}
    </span>
  );
}

function PanelTitle({ children, tip }: { children: React.ReactNode; tip?: React.ReactNode }) {
  return (
    <h2 className="flex items-center text-[clamp(1.75rem,2.6vw,2.25rem)] leading-[1.06]">
      {children}
      {tip && (
        <InfoTip label="More about this section" align="start">
          {tip}
        </InfoTip>
      )}
    </h2>
  );
}

type Drafting = (title: string) => boolean;

function IntroPanel({ guide, sources, onDo, drafting }: { guide: Guide; sources: SourceIndex; onDo: (t: AssistantTask) => void; drafting: Drafting }) {
  return (
    <div className="space-y-16">
      <section>
        <PanelTitle tip="Have these ready before you open the provider's console. Missing ones are the usual cause of rejected reviews.">What you need first</PanelTitle>
        <ul className="panels mt-6 sm:grid-cols-2">
          {guide.prerequisites.map((p) => (
            <li key={p.item} className="p-5">
              <p className="font-medium">{p.item}</p>
              <p className="mt-1 text-sm [overflow-wrap:anywhere] text-ink-2">{p.why}</p>
              <div className="mt-2">
                <EvidenceTag evidence={p.evidence} sources={sources} />
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <PanelTitle
          tip="How the steps split between an AI assistant, you, and waiting on the provider. Click a card to see its steps."
        >
          Who does what
        </PanelTitle>
        <WhoDoesWhat guide={guide} onDo={onDo} drafting={drafting} />
      </section>
    </div>
  );
}

// Three counts; click one to see which steps fall to it.
function WhoDoesWhat({ guide, onDo, drafting }: { guide: Guide; onDo: (t: AssistantTask) => void; drafting: Drafting }) {
  const [open, setOpen] = useState<keyof typeof OWNER | null>(null);
  const owners = ["agent", "human", "wait"] as const;
  const steps = (o: keyof typeof OWNER) => guide.steps.map((s, i) => ({ ...s, n: i + 1 })).filter((s) => s.owner === o);
  return (
    <div className="mt-6">
      <div className="panels grid-cols-3">
        {owners.map((o) => {
          const n = steps(o).length;
          const active = open === o;
          return (
            <button
              key={o}
              type="button"
              aria-expanded={active}
              aria-controls="who-panel"
              onClick={() => setOpen(active ? null : o)}
              className={`p-5 text-left transition-colors ${active ? "!bg-faint" : "hover:!bg-faint"}`}
            >
              <span className="flex items-start justify-between gap-2">
                <span className="measured text-3xl leading-none">{n}</span>
                <svg viewBox="0 0 20 20" className={`mt-1.5 size-4 shrink-0 text-muted transition-transform ${active ? "rotate-180" : ""}`} aria-hidden>
                  <path d="M5 7.5l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
              <span className={`mt-3 inline-block rounded-[4px] px-2 py-0.5 text-sm font-medium ${OWNER[o].cls}`}>{OWNER[o].label}</span>
              <span className="block text-xs text-muted">{n === 1 ? "step" : "steps"}</span>
            </button>
          );
        })}
      </div>
      {open && (
        <div id="who-panel" className="mt-3 rounded-[var(--radius-card)] border border-line bg-surface p-5">
          <p className="text-sm text-muted">{OWNER[open].hint}</p>
          {steps(open).length === 0 ? (
            <p className="mt-3 text-sm">None for this provider.</p>
          ) : (
            <ul className="mt-3 divide-y divide-line">
              {steps(open).map((s) => (
                <li key={s.n} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
                  <span className="min-w-0 flex-1 font-medium">
                    {s.n}. {s.title}
                  </span>
                  {s.duration && <span className="measured text-sm text-muted">{formatRange(s.duration)}</span>}
                  {open === "agent" && (
                    <>
                      <DoButton drafting={drafting(s.title)} onClick={() => onDo({ kind: "draft", title: s.title, detail: s.detail })} />
                      <CopyPrompt prompt={buildPrompt(guide, s.title, s.detail, s.url)} />
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

// The steps double as a checklist: tick each one off as you go. Progress is a per-browser
// convenience, so localStorage is enough.
function StepsPanel({ guide, sources, onDo, drafting }: { guide: Guide; sources: SourceIndex; onDo: (t: AssistantTask) => void; drafting: Drafting }) {
  const key = `checklist:${guide.app.slug}`;
  const [done, setDone] = useState<number[]>([]);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? "[]");
      if (Array.isArray(saved)) setDone(saved.filter((n) => Number.isInteger(n)));
    } catch {
      // storage unavailable (private mode): start empty
    }
  }, [key]);

  function toggle(i: number) {
    const next = done.includes(i) ? done.filter((n) => n !== i) : [...done, i];
    setDone(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // ignore
    }
  }

  const total = guide.steps.length;
  const complete = total > 0 && done.length >= total;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PanelTitle tip="Tick each step off as you go. Your progress is saved in this browser. Expand a step for details and links.">Steps involved</PanelTitle>
        <div className="flex items-center gap-3 text-sm text-muted">
          <ProgressRing value={total ? done.length / total : 0} complete={complete} />
          <span role="status" className={complete ? "font-medium text-ok" : "measured"}>
            <Reading value={complete ? "All steps done" : `${done.length}/${total} done`} />
          </span>
          {done.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setDone([]);
                try {
                  localStorage.removeItem(key);
                } catch {}
              }}
              className="underline underline-offset-2 hover:text-ink"
            >
              Reset
            </button>
          )}
        </div>
      </div>
      <ol className="mt-6 divide-y divide-line overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface">
        {guide.steps.map((s, i) => {
          const checked = done.includes(i);
          return (
            <li key={i} className={`flex gap-4 px-5 py-4 transition-colors duration-300 ${checked ? "bg-ok-soft" : ""}`}>
              <StepCheck checked={checked} onChange={() => toggle(i)} label={`Mark step ${i + 1} done: ${s.title}`} />
              <details className="group/step min-w-0 flex-1">
                <summary className="flex cursor-pointer list-none items-start gap-3 [&::-webkit-details-marker]:hidden">
                  <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
                    {/* The strike is always there; ticking fades its colour in, so it lands without moving text. */}
                    <span className={`line-through transition-colors duration-300 ${checked ? "text-muted decoration-line-2" : "decoration-transparent"}`}>
                      <span className="measured mr-2 text-muted">{i + 1}</span>
                      {s.title}
                    </span>
                    {/* AI steps are identified by their "Do it with AI" button, so they skip the tag. */}
                    {(s.owner !== "agent" || checked) && <OwnerTag owner={s.owner} />}
                    {s.owner === "agent" && !checked && (
                      <>
                        <DoButton drafting={drafting(s.title)} onClick={() => onDo({ kind: "draft", title: s.title, detail: s.detail })} />
                        <CopyPrompt prompt={buildPrompt(guide, s.title, s.detail, s.url)} />
                      </>
                    )}
                    {s.duration && <span className="measured text-sm text-muted">{formatRange(s.duration)}</span>}
                  </span>
                  <svg viewBox="0 0 20 20" className="mt-1 size-4 shrink-0 text-muted transition-transform group-open/step:rotate-180" aria-hidden>
                    <path d="M5 7.5l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </summary>
                <div className="mt-2 space-y-2 pb-1">
                  <p className="leading-relaxed [overflow-wrap:anywhere] text-ink-2">{s.detail}</p>
                  {s.url && (
                    <a href={safeHref(s.url)} target="_blank" rel="noreferrer" className="block truncate text-sm text-cobalt underline underline-offset-2">
                      {s.url.replace(/^https:\/\//, "")}
                    </a>
                  )}
                  <EvidenceTag evidence={s.evidence} sources={sources} />
                </div>
              </details>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function PermissionsPanel({ guide, sources }: { guide: Guide; sources: SourceIndex }) {
  return (
    <div>
      <PanelTitle tip="Providers review apps based on the permissions (scopes) they request. Asking for less usually means less review.">Permissions</PanelTitle>
      <p className="mt-1 text-muted">Ask for the lowest tier your agent needs. Higher tiers add review time.</p>
      <ul className="mt-6 divide-y divide-line rounded-[var(--radius-card)] border border-line bg-surface">
        {guide.scopeTiers.map((t) => (
          <li key={t.tier} className="grid gap-2 p-5 sm:grid-cols-[1fr_auto] sm:gap-6">
            <div className="min-w-0">
              <p className="font-medium">{t.tier}</p>
              <div className="mt-1.5 flex flex-wrap gap-1">
                {t.examples.slice(0, 5).map((x) => (
                  <code key={x} className="measured max-w-full rounded-[4px] bg-faint px-1.5 py-0.5 text-xs [overflow-wrap:anywhere]" title={x}>
                    {x.replace(/^https:\/\/www\.googleapis\.com\/auth\//, "")}
                  </code>
                ))}
              </div>
              <p className="mt-2 text-sm leading-relaxed [overflow-wrap:anywhere] text-ink-2">{t.impact}</p>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm sm:flex-col sm:items-end">
              {t.reviewRequired ? <span className="font-medium text-bad">Review required</span> : <span className="font-medium text-ok">No review</span>}
              <span className="measured text-ink-2">{formatRange(t.time)}</span>
              <EvidenceTag evidence={t.evidence} sources={sources} align="end" />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

// Good-to-know items grouped by what they affect, so a developer can jump to the topic they care about.
const TOPICS = [
  { id: "tokens", label: "Tokens & sessions", test: /token|refresh|expir|session|re-?auth|consent/i },
  { id: "limits", label: "Limits & quotas", test: /rate limit|quota|per (minute|second|hour|day)|requests?\/|throttl|\bcap\b|capped|limit/i },
  { id: "policy", label: "Data & AI policy", test: /\bAI\b|LLM|machine learning|\bML\b|train|policy|terms|privacy|store|retention|gdpr|compliance/i },
  { id: "admins", label: "Installs & admins", test: /admin|workspace|tenant|organi[sz]ation|\borg\b|install|team|account owner/i },
  { id: "pricing", label: "Pricing & plans", test: /\$|price|pricing|paid|plan|tier|subscription|fee|premium|enterprise/i },
] as const;

function topicOf(text: string): string {
  return TOPICS.find((t) => t.test.test(text))?.id ?? "other";
}

function KnowPanel({ guide, sources }: { guide: Guide; sources: SourceIndex }) {
  const groups = [...TOPICS, { id: "other", label: "Other" }]
    .map((t) => ({ ...t, items: guide.nuances.filter((n) => topicOf(n.text) === t.id) }))
    .filter((g) => g.items.length);
  return (
    <div>
      <PanelTitle tip="Things that don't block setup but tend to surprise developers later.">Good to know</PanelTitle>
      <div className="mt-6 space-y-8">
        {groups.map((g) => (
          <section key={g.id}>
            <h3 className="text-[0.9375rem] text-muted">{g.label}</h3>
            <ul className="mt-3 divide-y divide-line rounded-[var(--radius-card)] border border-line bg-surface">
              {g.items.map((n) => (
                <li key={n.text} className="flex gap-4 px-5 py-4">
                  <div className="min-w-0 flex-1">
                    <p className="leading-relaxed [overflow-wrap:anywhere] text-ink-2">{n.text}</p>
                  </div>
                  <div className="shrink-0 pt-0.5">
                    <EvidenceTag evidence={n.evidence} sources={sources} align="end" />
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

// Marks the searched-for words inside a row, so you can see why it matched.
function Highlight({ text, words }: { text: string; words: string[] }) {
  if (!words.length) return text;
  const re = new RegExp(`(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi");
  return text.split(re).map((part, i) =>
    i % 2 ? (
      <mark key={i} className="-mx-0.5 rounded-[3px] bg-accent-soft px-0.5 text-ink [box-decoration-break:clone]">
        {part}
      </mark>
    ) : (
      part
    ),
  );
}

function TroubleshootPanel({ guide, sources }: { guide: Guide; sources: SourceIndex }) {
  const [query, setQuery] = useState("");
  const words = query.toLowerCase().split(/\W+/).filter((w) => w.length > 2);
  const matches = guide.blockers.filter((b) => !words.length || words.some((w) => `${b.symptom} ${b.cause} ${b.fix}`.toLowerCase().includes(w)));
  return (
    <div>
      <PanelTitle tip="Known problems developers hit with this provider, each with the cause and the fix.">Troubleshoot</PanelTitle>
      <label htmlFor="blocker-q" className="sr-only">
        Paste an error message or describe the problem
      </label>
      <input
        id="blocker-q"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Paste an error message or describe the problem"
        className="mt-6 h-12 w-full rounded-[var(--radius-pill)] border border-line-2 bg-faint px-4 placeholder:text-muted"
      />
      <p className="sr-only" role="status">
        {words.length ? `${matches.length} of ${guide.blockers.length} known problems match` : ""}
      </p>
      {/* Rows that stop matching fade out and the rest glide up into place (layout animation);
          rows that match again fade back in. The first render is plain, so nothing hides on load. */}
      {matches.length > 0 && (
        <ul className="mt-4 overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface">
          <AnimatePresence initial={false} mode="popLayout">
            {matches.map((b, i) => (
              <motion.li
                key={b.symptom}
                layout="position"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, transition: { duration: 0.12 } }}
                transition={{ type: "spring", stiffness: 500, damping: 40, mass: 0.8 }}
                className={i > 0 ? "border-t border-line" : ""}
              >
                <details className="group" open={words.length > 0 && matches.length <= 2}>
                  <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-5 py-3.5 hover:bg-faint [&::-webkit-details-marker]:hidden">
                    <span className="min-w-0 flex-1">
                      <Highlight text={b.symptom} words={words} />
                    </span>
                    <Chevron />
                  </summary>
                  <div className="space-y-2 px-5 pb-5">
                    <p className="[overflow-wrap:anywhere] text-ink-2">
                      <span className="text-muted">Why: </span>
                      <Highlight text={b.cause} words={words} />
                    </p>
                    <p className="[overflow-wrap:anywhere] text-ink-2">
                      <span className="font-medium text-ok">Fix: </span>
                      <Highlight text={b.fix} words={words} />
                    </p>
                    <EvidenceTag evidence={b.evidence} sources={sources} />
                  </div>
                </details>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
      {matches.length === 0 && (
        <motion.p className="mt-4 text-muted" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
          No known problem matches that. Try “Chat about this guide”, or check the official docs under Resources.
        </motion.p>
      )}
    </div>
  );
}

function ResourcesPanel({ guide }: { guide: Guide }) {
  return (
    <div className="space-y-16">
      <section>
        <PanelTitle tip="The agent's own trail: what it read, what it tried, what it decided to dig into and why, and what its audit changed.">How this guide was made</PanelTitle>
        <div className="mt-3">
          <ResearchTrail guide={guide} />
        </div>
      </section>

      <section>
        <PanelTitle>Official docs</PanelTitle>
        <ul className="panels mt-6 sm:grid-cols-2">
          {guide.officialDocs.map((d) => (
            <li key={d.url}>
              <a href={safeHref(d.url)} target="_blank" rel="noreferrer" title={d.url} className="flex h-full min-h-14 items-center justify-between gap-3 px-5 py-3 hover:bg-faint">
                <span>{d.label}</span>
                <svg viewBox="0 0 16 16" className="size-3.5 shrink-0 text-muted" aria-hidden>
                  <path d="M6 3h7v7M13 3L5 11" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </a>
            </li>
          ))}
        </ul>
      </section>

      {guide.verification.corrections.length > 0 && (
        <section>
          <PanelTitle tip="Claims a person checked against the provider's docs or a real setup attempt, and changed.">What we corrected</PanelTitle>
          <ul className="mt-6 divide-y divide-line rounded-[var(--radius-card)] border border-line bg-surface">
            {guide.verification.corrections.map((c) => (
              <li key={c.claim} className="p-4 text-sm">
                <p className="font-medium">{c.claim}</p>
                <p className="mt-1 text-muted line-through">{c.before}</p>
                <p className="mt-0.5 text-ink">{c.after}</p>
                <a href={safeHref(c.source)} target="_blank" rel="noreferrer" className="mt-1 inline-block break-all text-cobalt underline underline-offset-2">
                  Source
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <div className="rounded-[var(--radius-card)] border border-line bg-faint p-6">
          <h3 className="text-xl">Still uncertain</h3>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-ink-2">
            {guide.verification.openQuestions.length ? guide.verification.openQuestions.map((x) => <li key={x}>{x}</li>) : <li>Nothing outstanding.</li>}
          </ul>
        </div>
      </section>

      <section>
        <PanelTitle tip="Every claim in this guide cites one or more of these. Numbers match the citations in the chat.">Sources</PanelTitle>
        <div className="mt-3">
          <EvidenceLegend />
        </div>
        <ol className="mt-4 space-y-2 text-sm">
          {guide.sources.map((s, i) => (
            <li key={s.id} id={`source-${s.id}`} className="grid grid-cols-[2rem_1fr]">
              <span className="measured text-muted">[{i + 1}]</span>
              <a href={safeHref(s.url)} target="_blank" rel="noreferrer" className="break-words text-cobalt underline decoration-cobalt/30 underline-offset-2 hover:decoration-cobalt">
                {s.title}
              </a>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

// While its draft is being written it steps back to an outline and shimmers "Drafting…".
function DoButton({ onClick, drafting = false }: { onClick: () => void; drafting?: boolean }) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onClick();
      }}
      aria-busy={drafting}
      title="The AI does this step for you here, using the guide and your product details"
      className={`inline-flex min-h-8 shrink-0 items-center rounded-[4px] border px-2.5 text-xs font-medium transition-[background-color,border-color,color,opacity] duration-200 ${
        drafting ? "border-cool/50 bg-cool-soft" : "border-cool bg-cool text-surface hover:opacity-90"
      }`}
    >
      <AiLabel drafting={drafting}>Do it with AI</AiLabel>
    </button>
  );
}

function Chevron() {
  return (
    <svg viewBox="0 0 20 20" className="size-4 shrink-0 text-muted transition-transform group-open:rotate-180" aria-hidden>
      <path d="M5 7.5l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
