"use client";

import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import type { StageId } from "@/lib/agent/pipeline";
import { PaletteButton } from "@/components/ui/command-palette";
import { Reading } from "@/components/ui/reading";
import { TextLoop } from "@/components/ui/text-loop";
import { TextShimmer } from "@/components/ui/text-shimmer";
import { Typewriter } from "@/components/typewriter";
import { TIPS } from "@/lib/tips";
import { safeHref } from "@/lib/request-guard";

export type StageState = { status: "pending" | "active" | "done"; detail?: string };
export type PageRead = { title: string; url: string };

export type ResearchViewProps = {
  app: string;
  stages: Record<string, StageState>;
  searches: string[];
  reads: PageRead[];
  error: string | null;
  elapsed: number;
  finished: boolean;
  cachedHit: boolean;
};

// Each stage in three tenses: still to come, happening now, and done.
const STAGES: { id: StageId; pending: string; active: (app: string) => string; done: string }[] = [
  { id: "screen", pending: "Identify the app", active: (a) => `Identifying ${a}`, done: "Identified the app" },
  { id: "probe", pending: "Probe live OAuth endpoints", active: () => "Probing live OAuth endpoints", done: "Probed live OAuth endpoints" },
  { id: "research", pending: "Find and read the official docs", active: (a) => `Reading ${a}’s developer docs`, done: "Read the official docs" },
  { id: "attempt", pending: "Try the first setup steps, logged out", active: () => "Trying the first setup steps, logged out", done: "Tried the first setup steps, logged out" },
  { id: "gaps", pending: "Look into what’s still unclear", active: () => "Looking into what’s still unclear", done: "Looked into what was still unclear" },
  { id: "links", pending: "Check every cited link", active: () => "Checking every cited link", done: "Checked every cited link" },
  { id: "audit", pending: "Audit claims against sources", active: () => "Auditing claims against sources", done: "Audited claims against sources" },
  { id: "save", pending: "Save a shareable guide", active: () => "Saving a shareable guide", done: "Saved a shareable guide" },
];

const EASE = [0.16, 1, 0.3, 1] as const;

const host = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

// The research screen: the run's trail on the left, what the agent found on the right.
// Presentation only; the run itself lives in generate-run.tsx.
export function ResearchView(props: ResearchViewProps) {
  const { app, stages, error, cachedHit, finished } = props;
  const researching = Object.keys(stages).length > 0;

  if (cachedHit) {
    return (
      <Shell>
        <div className="flex max-w-[44rem] flex-col gap-5">
          <Back />
          <p className="text-[0.9375rem] font-medium text-ok">Guide ready</p>
          <h1 className="text-[clamp(2.5rem,4.6vw,4rem)] leading-[1.04]">{app} is already in the library</h1>
          <p className="max-w-[52ch] text-lg text-ink-2">Opening the saved guide. Nothing new needs to be researched.</p>
        </div>
      </Shell>
    );
  }

  if (error) {
    return (
      <Shell>
        <div className="grid gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
          <div className="flex flex-col gap-5">
            <Back />
            <p className="text-[0.9375rem] text-muted">Research stopped</p>
            <h1 className="text-[clamp(2.5rem,4.6vw,4rem)] leading-[1.04]">No guide for {app}</h1>
            <div role="alert" className="flex gap-3 rounded-[var(--radius-card)] border border-line bg-surface p-5">
              <span aria-hidden className="mt-2 block size-2 shrink-0 rounded-full bg-bad" />
              <p className="text-ink">{error}</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link href="/guides" className="btn btn-primary">
                Browse all guides
              </Link>
              <PaletteButton className="btn">Search for another app</PaletteButton>
            </div>
          </div>
          {researching && (
            <div className="flex flex-col gap-4">
              <h2 className="text-[0.9375rem] text-muted">How far the agent got</h2>
              <Trail app={app} stages={stages} stopped />
            </div>
          )}
        </div>
      </Shell>
    );
  }

  return <Running {...props} researching={researching} finished={finished} />;
}

// A visit from another site: ask before spending on research.
export function ConfirmStart({ app, onStart }: { app: string; onStart: () => void }) {
  return (
    <div className="flex max-w-[44rem] flex-col gap-5 pt-10 pb-28 lg:pt-14">
      <p className="text-[0.9375rem] text-muted">Not in the library yet</p>
      <h1 className="text-[clamp(2.5rem,4.6vw,4rem)] leading-[1.04]">Research {app}?</h1>
      <p className="max-w-[52ch] text-lg text-ink-2">An agent will read {app}&rsquo;s developer docs, try the first setup steps logged out, and write a guide. It takes about two minutes.</p>
      <div className="mt-1 flex flex-wrap gap-3">
        <button type="button" onClick={onStart} className="btn btn-primary">
          Start research
        </button>
        <Link href="/guides" className="btn">
          Browse all guides
        </Link>
      </div>
    </div>
  );
}

export function NoApp() {
  return (
    <div className="flex max-w-[44rem] flex-col gap-5 pt-10 pb-28 lg:pt-14">
      <h1 className="text-[clamp(2.5rem,4.6vw,4rem)] leading-[1.04]">Which app?</h1>
      <p className="max-w-[52ch] text-lg text-ink-2">Pick an app on the home page, or search for one, to open its guide or research a new one.</p>
      <div className="mt-1">
        <Link href="/guides" className="btn btn-primary">
          Browse all guides
        </Link>
      </div>
    </div>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return <div className="pt-10 pb-28 lg:pt-14">{children}</div>;
}

function Back() {
  return (
    <Link href="/" className="self-start text-[0.9375rem] text-muted underline decoration-line-2 underline-offset-4 hover:text-ink">
      All guides
    </Link>
  );
}

function Running({ app, stages, searches, reads, elapsed, finished, researching }: ResearchViewProps & { researching: boolean }) {
  const narration = useNarration(app, stages, searches, reads, researching, finished);
  const reduce = useReducedMotion();

  return (
    <Shell>
      <div className="grid gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
        <div className="flex min-w-0 flex-col gap-6">
          <Back />
          <div className="flex flex-col gap-3">
            <AnimatePresence mode="wait" initial={false}>
              {finished ? (
                <motion.p
                  key="ready"
                  className="text-[0.9375rem] font-medium text-ok"
                  initial={reduce ? { opacity: 0 } : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, ease: EASE }}
                >
                  Guide ready
                </motion.p>
              ) : (
                <motion.p key="live" className="text-[0.9375rem] text-muted" exit={{ opacity: 0 }}>
                  {researching ? "Researching live" : "Looking it up"}
                </motion.p>
              )}
            </AnimatePresence>
            <h1 className="text-[clamp(2.75rem,5.4vw,4.75rem)] leading-[1.03] [overflow-wrap:anywhere]">{app}</h1>
            <p className="text-[0.9375rem] text-muted">
              {researching ? (
                <>
                  <Reading value={clock(elapsed)} className="measured text-cool" /> {finished ? "to research" : "elapsed, usually one to three minutes"}
                </>
              ) : (
                "Checking the library first"
              )}
            </p>
          </div>

          <Narration lines={narration} />

          <div className="mt-2">
            <h2 className="sr-only">Progress</h2>
            <Trail app={app} stages={stages} />
          </div>
        </div>

        <Findings stages={stages} searches={searches} reads={reads} researching={researching} finished={finished} />
      </div>
    </Shell>
  );
}

// The agent's running commentary: the newest line types out, earlier ones stay put and fade back.
function Narration({ lines }: { lines: { id: number; text: string }[] }) {
  const reduce = useReducedMotion();
  const newest = lines.at(-1);
  const earlier = lines.slice(-3, -1);
  return (
    <div className="flex min-h-[7.5rem] flex-col justify-end gap-1.5 border-l border-line-2 pl-4" aria-live="polite">
      <ul className="flex flex-col gap-1.5 text-[0.9375rem] text-muted">
        <AnimatePresence initial={false}>
          {earlier.map((l) => (
            <motion.li key={l.id} layout={!reduce} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3, ease: EASE }}>
              {l.text}
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
      {newest && (
        <p className="text-lg leading-snug text-ink">
          <Typewriter key={newest.id} text={newest.text} speed={22} startDelay={120} />
        </p>
      )}
    </div>
  );
}

// Turns stage changes, searches and reads into short sentences, newest last.
function useNarration(app: string, stages: Record<string, StageState>, searches: string[], reads: PageRead[], researching: boolean, finished: boolean) {
  const [lines, setLines] = useState<{ id: number; text: string }[]>([]);
  const seen = useRef({ searches: 0, reads: 0, stages: {} as Record<string, string>, finished: false, id: 0 });

  useEffect(() => {
    const s = seen.current;
    const next: string[] = [];
    for (const st of STAGES) {
      const cur = stages[st.id];
      if (!cur || s.stages[st.id] === cur.status) continue;
      s.stages[st.id] = cur.status;
      if (cur.status === "active") next.push(st.active(app));
      else if (cur.status === "done" && cur.detail && st.id !== "screen") next.push(cur.detail);
    }
    if (searches.length > s.searches) {
      const q = searches.at(-1)!;
      next.push(searches.length - s.searches > 1 ? `Ran ${searches.length - s.searches} searches, the last for “${q}”` : `Searching for “${q}”`);
      s.searches = searches.length;
    }
    if (reads.length > s.reads) {
      const r = reads.at(-1)!;
      const n = reads.length - s.reads;
      next.push(n > 1 ? `Read ${n} pages, including ${r.title} on ${host(r.url)}` : `Reading ${r.title} on ${host(r.url)}`);
      s.reads = reads.length;
    }
    if (finished && !s.finished) {
      s.finished = true;
      next.push(`Opening the ${app} guide`);
    }
    if (!researching && !finished && s.id === 0 && next.length === 0) next.push("Checking whether this app is already in the library");
    if (next.length === 0) return;
    // Lines come from props changing; batch them into the log in one update.
    setLines((l) => [...l, ...next.map((text) => ({ id: ++s.id, text }))].slice(-6));
  }, [app, stages, searches, reads, researching, finished]);

  return lines;
}

// The stage list on a 1px spine. The cool part of the spine fills as stages complete.
function Trail({ app, stages, stopped = false }: { app: string; stages: Record<string, StageState>; stopped?: boolean }) {
  const reduce = useReducedMotion();
  const doneCount = STAGES.filter((s) => stages[s.id]?.status === "done").length;
  const lastIndex = STAGES.reduce((n, s, i) => (stages[s.id] ? i : n), -1);
  const fill = STAGES.length > 1 ? Math.max(0, lastIndex) / (STAGES.length - 1) : 0;
  return (
    <ol className="relative flex flex-col" aria-label={`${doneCount} of ${STAGES.length} steps done`}>
      <span aria-hidden className="absolute top-3 bottom-3 left-[7px] w-px bg-line" />
      <span
        aria-hidden
        className="absolute top-3 bottom-3 left-[7px] w-px origin-top bg-cool transition-transform duration-700 ease-[var(--ease-out-expo)]"
        style={{ transform: `scaleY(${fill})` }}
      />
      {STAGES.map((s) => {
        const st = stages[s.id]?.status ?? "pending";
        const failed = stopped && st === "active";
        const detail = stages[s.id]?.detail;
        return (
          <li key={s.id} className="relative grid grid-cols-[15px_minmax(0,1fr)] gap-4 py-2.5">
            <span className="relative flex h-6 items-center justify-center">
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={failed ? "failed" : st}
                  className="flex items-center justify-center"
                  initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.5 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.35, ease: EASE }}
                >
                  <Marker status={failed ? "failed" : st} />
                </motion.span>
              </AnimatePresence>
            </span>
            <div className="min-w-0">
              {st === "active" && !stopped ? (
                <TextShimmer as="p" className="leading-6 font-medium">
                  {s.active(app)}
                </TextShimmer>
              ) : (
                <p className={`leading-6 ${st === "pending" ? "text-muted" : failed ? "font-medium text-bad" : "text-ink"}`}>
                  {st === "done" ? s.done : failed ? `Stopped while ${s.active(app).charAt(0).toLowerCase()}${s.active(app).slice(1)}` : s.pending}
                </p>
              )}
              <AnimatePresence initial={false}>
                {st === "done" && detail && (
                  <motion.p
                    key="detail"
                    className="mt-0.5 text-sm text-muted [overflow-wrap:anywhere]"
                    initial={reduce ? { opacity: 0 } : { opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.35, ease: EASE }}
                  >
                    {detail}
                  </motion.p>
                )}
              </AnimatePresence>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function Marker({ status }: { status: StageState["status"] | "failed" }) {
  if (status === "done")
    return (
      <svg viewBox="0 0 16 16" className="size-[15px] text-cool" role="img" aria-label="Done">
        <circle cx="8" cy="8" r="7.25" fill="var(--c-paper)" stroke="currentColor" strokeWidth="1.5" />
        <path d="M4.75 8.25l2.1 2.1 4.4-4.6" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  if (status === "active")
    return (
      <span role="img" aria-label="In progress" className="flex size-[15px] items-center justify-center rounded-full border-[1.5px] border-cool bg-paper">
        <span className="block size-[5px] rounded-full bg-cool motion-safe:animate-[blink_1.6s_ease-in-out_infinite]" />
      </span>
    );
  if (status === "failed")
    return (
      <span role="img" aria-label="Stopped" className="flex size-[15px] items-center justify-center rounded-full border-[1.5px] border-bad bg-paper">
        <span className="block size-[5px] rounded-full bg-bad" />
      </span>
    );
  return <span role="img" aria-label="Not started" className="block size-[7px] rounded-full border border-line-2 bg-paper" />;
}

// The live findings panel: counts, queries, pages read and live checks, then tips while you wait.
function Findings({ stages, searches, reads, researching, finished }: { stages: Record<string, StageState>; searches: string[]; reads: PageRead[]; researching: boolean; finished: boolean }) {
  const reduce = useReducedMotion();
  const checks = [
    ...(stages.probe?.status === "done" && stages.probe.detail ? [stages.probe.detail] : []),
    ...(stages.attempt?.status === "done" && stages.attempt.detail ? stages.attempt.detail.split("; ").filter(Boolean) : []),
  ];
  const enter = reduce ? { opacity: 0 } : { opacity: 0, y: 6 };
  // Newest first, so a new arrival lands at the top where the eye already is.
  const newestReads = [...reads].reverse();
  const newestSearches = [...searches].reverse();

  return (
    <section aria-labelledby="found-title" className="flex min-w-0 flex-col gap-6 lg:pt-10">
      <div className="panels">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-6 pt-6 pb-5">
          <h2 id="found-title" className="text-[1.375rem] leading-tight">
            What the agent found
          </h2>
          <p className="text-[0.9375rem] text-muted">{finished ? "Finished" : researching ? "Filling in live" : "Starts once the run begins"}</p>
        </div>

        <dl className="grid grid-cols-3 divide-x divide-line">
          <Count label="Queries" value={searches.length} />
          <Count label="Pages read" value={reads.length} />
          <Count label="Live checks" value={checks.length} />
        </dl>

        <div className="px-6 py-5">
          <h3 className="text-[0.9375rem] text-muted">Searched for</h3>
          {newestSearches.length ? (
            <ul className="mt-3 flex max-h-[11rem] flex-col gap-2 overflow-y-auto">
              <AnimatePresence initial={false}>
                {newestSearches.map((q, i) => (
                  <motion.li key={searches.length - i} initial={enter} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: EASE }} className="measured text-sm text-cool [overflow-wrap:anywhere]">
                    {q}
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          ) : (
            <p className="mt-2 text-sm text-muted">{researching ? "Search queries appear here as the agent runs them." : "Nothing yet."}</p>
          )}
        </div>

        <div className="px-6 py-5">
          <h3 className="text-[0.9375rem] text-muted">Pages read</h3>
          {newestReads.length ? (
            <ul className="mt-3 flex max-h-[19rem] flex-col gap-3 overflow-y-auto">
              <AnimatePresence initial={false}>
                {newestReads.map((r) => (
                  <motion.li key={r.url} initial={enter} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: EASE }} className="min-w-0">
                    <a href={safeHref(r.url)} target="_blank" rel="noreferrer" className="block truncate text-ink hover:text-person hover:underline hover:decoration-line-2 hover:underline-offset-4">
                      {r.title}
                    </a>
                    <span className="measured block truncate text-sm text-muted">{host(r.url)}</span>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          ) : (
            <p className="mt-2 text-sm text-muted">{researching ? "Official pages appear here as the agent opens them." : "Nothing yet."}</p>
          )}
        </div>

        <div className="px-6 py-5">
          <h3 className="text-[0.9375rem] text-muted">Live checks, logged out</h3>
          {checks.length ? (
            <ul className="mt-3 flex flex-col gap-2">
              <AnimatePresence initial={false}>
                {checks.map((c) => (
                  <motion.li key={c} initial={enter} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: EASE }} className="flex gap-3 text-[0.9375rem] text-ink-2">
                    <span aria-hidden className="mt-[0.55em] block size-1.5 shrink-0 rounded-full bg-cool" />
                    <span className="min-w-0 [overflow-wrap:anywhere]">{c}</span>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          ) : (
            <p className="mt-2 text-sm text-muted">The agent probes the provider&rsquo;s OAuth endpoints and tries the first setup steps without signing in.</p>
          )}
        </div>
      </div>

      {!finished && (
        <aside aria-labelledby="tips-title" className="rounded-[var(--radius-card)] border border-line px-6 py-5">
          <h2 id="tips-title" className="text-[0.9375rem] text-muted">
            While you wait
          </h2>
          <TextLoop label="OAuth tips from the library" interval={8000} className="mt-2">
            {TIPS.map((t) => (
              <div key={t.text}>
                <p className="max-w-[62ch] leading-relaxed text-ink">{t.text}</p>
                {t.href && (
                  <a href={t.href} target="_blank" rel="noreferrer" className="mt-1 inline-block text-sm text-muted underline decoration-line-2 underline-offset-4 hover:text-ink">
                    Source
                  </a>
                )}
              </div>
            ))}
          </TextLoop>
        </aside>
      )}
    </section>
  );
}

function Count({ label, value }: { label: string; value: number }) {
  return (
    <div className="px-4 py-4 sm:px-6">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="mt-1">
        <Reading value={String(value)} className="measured text-[1.75rem] leading-none text-ink" />
      </dd>
    </div>
  );
}
