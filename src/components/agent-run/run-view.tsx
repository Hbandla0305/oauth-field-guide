"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { TERMINAL, type RunView as View } from "@/lib/harness/types";
import { advanceRun, cancelRun, decide, getRun } from "./api";
import { ApprovalCard } from "./approval-card";
import { Notice, SignInPrompt, StatusChip, errorFor, useSignedIn } from "./parts";
import { Timeline } from "./timeline";
import { credits, kindWords, limitHit, when } from "./words";

const LIVE = new Set(["running", "queued"]);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// New events join by seq, so a repeated or overlapping response never duplicates a row.
function merge(prev: View, next: View): View {
  const seen = new Set(prev.events.map((e) => e.seq));
  const events = [...prev.events, ...next.events.filter((e) => !seen.has(e.seq))].sort((a, b) => a.seq - b.seq);
  const decided = new Set(events.flatMap((e) => (e.event.type === "approval_decided" ? [e.event.approvalId] : [])));
  const approvals = [...next.approvals, ...prev.approvals.filter((a) => !next.approvals.some((n) => n.id === a.id))].filter((a) => !decided.has(a.id));
  const artifacts = [...prev.artifacts, ...next.artifacts.filter((a) => !prev.artifacts.some((p) => p.id === a.id))];
  return { run: next.run, events, approvals: next.run.status === "waiting_approval" ? approvals : [], artifacts };
}

function useVisible() {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const on = () => setVisible(document.visibilityState === "visible");
    on();
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, []);
  return visible;
}

type Pulse = { state: "idle" } | { state: "working" } | { state: "retrying"; seconds: number } | { state: "stopped"; message: string };

export function RunView({ id, providerNames }: { id: string; providerNames: Record<string, string> }) {
  const signedIn = useSignedIn();
  const [view, setView] = useState<View | null>(null);
  const [loadError, setLoadError] = useState<{ status: number; message: string } | null>(null);
  const [pulse, setPulse] = useState<Pulse>({ state: "idle" });
  const visible = useVisible();
  const initialSeqs = useRef<Set<number> | null>(null);
  const viewRef = useRef<View | null>(null);
  viewRef.current = view;

  const load = useCallback(async () => {
    const after = viewRef.current?.events.at(-1)?.seq;
    const r = await getRun(id, after);
    if (r.ok) {
      if (!initialSeqs.current) initialSeqs.current = new Set(r.data.events.map((e) => e.seq));
      setView((prev) => (prev ? merge(prev, r.data) : r.data));
      setLoadError(null);
    } else if (!viewRef.current) setLoadError({ status: r.status, message: errorFor(r.status, "This run couldn't be loaded. Try again in a minute.") });
    return r.ok;
  }, [id]);

  useEffect(() => {
    if (signedIn === "in") load();
  }, [signedIn, load]);

  // Coming back to the tab: catch up on anything that happened elsewhere (another tab, the cron).
  useEffect(() => {
    if (visible && viewRef.current) load();
  }, [visible, load]);

  // The advance loop. One request at a time: a new loop waits for the previous one to finish, so
  // advance is never called concurrently from this tab. Stops when the run waits or ends, or the
  // tab is hidden; backs off on errors.
  const status = view?.run.status;
  const chain = useRef<Promise<void>>(Promise.resolve());
  useEffect(() => {
    if (!status || !LIVE.has(status) || !visible) return;
    let stopped = false;
    chain.current = chain.current.then(async () => {
      let wait = 0;
      while (!stopped) {
        setPulse({ state: "working" });
        const r = await advanceRun(id);
        // Whatever came back is kept, even if the loop was told to stop while it was in flight.
        if (r.ok) setView((prev) => (prev ? merge(prev, r.data) : r.data));
        if (stopped) break;
        if (r.ok) {
          wait = 0;
          if (!LIVE.has(r.data.run.status)) break;
          continue;
        }
        if (r.status === 401 || r.status === 403 || r.status === 404) {
          setPulse({ state: "stopped", message: errorFor(r.status, "") });
          return;
        }
        wait = Math.min(30, wait ? wait * 2 : 2);
        for (let s = wait; s > 0 && !stopped; s--) {
          setPulse({ state: "retrying", seconds: s });
          await sleep(1000);
        }
      }
      setPulse({ state: "idle" });
    });
    return () => {
      stopped = true;
    };
  }, [status, visible, id]);

  const onDecide = useCallback(
    async (approvalId: string, decision: "approve" | "reject", input?: Record<string, unknown>) => {
      const r = await decide(id, approvalId, { decision, ...(input ? { input } : {}) });
      if (!r.ok) {
        if (r.status === 409) {
          await load();
          return "This was already decided, maybe in another tab. The page is up to date now.";
        }
        return errorFor(r.status, r.error || "That didn't go through. Nothing was sent. Try again.");
      }
      setView((prev) => (prev ? { ...prev, approvals: prev.approvals.filter((a) => a.id !== approvalId) } : prev));
      await load();
      return null;
    },
    [id, load],
  );

  if (signedIn === "out" || loadError?.status === 401) {
    return (
      <main className="mx-auto max-w-[1360px] px-5 pt-14 pb-24 sm:px-8">
        <SignInPrompt next={`/agent/runs/${id}`} title="Sign in to see this run" detail="Runs belong to the account that started them." />
      </main>
    );
  }

  if (loadError) {
    return (
      <main className="mx-auto flex max-w-[1360px] flex-col gap-6 px-5 pt-14 pb-24 sm:px-8">
        <Notice tone="bad">{loadError.message}</Notice>
        <Link href="/agent/runs" className="btn self-start">
          Your agent runs
        </Link>
      </main>
    );
  }

  if (!view) {
    return (
      <main className="mx-auto max-w-[1360px] px-5 pt-14 pb-24 sm:px-8" aria-busy="true">
        <p className="text-muted">Loading the run</p>
      </main>
    );
  }

  const { run } = view;
  const terminal = TERMINAL.has(run.status);
  const live = LIVE.has(run.status);
  const fresh = (seq: number) => !initialSeqs.current?.has(seq);

  return (
    <main className="mx-auto max-w-[1360px] px-5 pt-10 pb-24 sm:px-8 lg:pt-14">
      <Link href="/agent/runs" className="inline-flex min-h-9 items-center gap-1.5 text-sm text-muted hover:text-ink">
        <svg viewBox="0 0 12 12" className="size-3" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
          <path d="M7.5 2.5L4 6l3.5 3.5" />
        </svg>
        Your agent runs
      </Link>

      <header className="mt-4 grid gap-8 border-b border-line pb-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-12">
        <div className="flex min-w-0 flex-col gap-4">
          <h1 className="text-[clamp(1.75rem,3vw,2.5rem)] leading-[1.1] whitespace-pre-line">{run.task}</h1>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[0.9375rem] text-muted">
            <StatusChip status={run.status} />
            {run.slug && (
              <Link href={`/guides/${encodeURIComponent(run.slug)}`} className="text-ink-2 underline decoration-line-2 underline-offset-4 hover:text-ink">
                {providerNames[run.slug] ?? run.slug} guide
              </Link>
            )}
            <span>
              Started <span className="measured">{when(run.createdAt)}</span>
            </span>
          </div>
          <LiveLine status={run.status} pulse={pulse} visible={visible} />
        </div>
        <div className="flex flex-col gap-4">
          <BudgetMeter view={view} />
          {!terminal && <CancelControl id={id} onDone={load} />}
        </div>
      </header>

      {terminal && <Outcome view={view} />}

      <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-12">
        <section aria-labelledby="timeline-title" className="min-w-0">
          <h2 id="timeline-title" className="mb-6 text-2xl">
            What it did
          </h2>
          <Timeline runId={id} events={view.events} fresh={fresh} live={live && pulse.state === "working"} />
          {view.approvals.length > 0 && (
            <div className="mt-8 flex flex-col gap-6">
              {view.approvals.map((a) => (
                <ApprovalCard key={a.id} approval={a} onDecide={(d, input) => onDecide(a.id, d, input)} />
              ))}
            </div>
          )}
        </section>
        {view.artifacts.length > 0 && (
          <aside aria-labelledby="kept-title" className="flex flex-col gap-4 lg:sticky lg:top-24 lg:self-start">
            <h2 id="kept-title" className="text-2xl">
              Documents
            </h2>
            <ul className="panels">
              {view.artifacts.map((a) => (
                <li key={a.id}>
                  <Link href={`/agent/runs/${encodeURIComponent(id)}/artifacts/${encodeURIComponent(a.id)}`} className="sweep flex flex-col gap-0.5 p-4">
                    <span className="text-sm text-muted">{kindWords(a.kind)}</span>
                    <span className="font-medium text-ink">{a.title}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </aside>
        )}
      </div>
    </main>
  );
}

// Honest about what is happening right now: working, retrying, paused in the background, or waiting.
function LiveLine({ status, pulse, visible }: { status: View["run"]["status"]; pulse: Pulse; visible: boolean }) {
  let text: string | null = null;
  let tone = "text-muted";
  if (pulse.state === "stopped") {
    text = pulse.message;
    tone = "text-bad";
  } else if (LIVE.has(status)) {
    if (!visible) text = "Paused while this tab is in the background. It picks up when you come back.";
    else if (pulse.state === "retrying") text = `Lost the connection. Trying again in ${pulse.seconds} s.`;
    else {
      text = "Working. Keep this tab open; if you leave, it pauses and picks up when you return.";
      tone = "text-cool";
    }
  } else if (status === "waiting_approval") text = "Paused until you answer below. It waits as long as you need.";
  else if (status === "waiting_external") text = "Paused until the provider answers. It checks once a day, so you can close this tab.";
  return (
    <p role="status" aria-live="polite" className={`flex min-h-6 items-center gap-2 text-[0.9375rem] ${tone}`}>
      {text && LIVE.has(status) && pulse.state !== "stopped" && visible && pulse.state !== "retrying" && (
        <span aria-hidden className="relative flex size-2">
          <span className="absolute inline-flex size-full rounded-full bg-cool opacity-60 motion-safe:animate-ping" />
          <span className="relative inline-flex size-2 rounded-full bg-cool" />
        </span>
      )}
      {text}
    </p>
  );
}

function BudgetMeter({ view }: { view: View }) {
  const { budget, used, payer } = view.run;
  const rows: { label: string; used: number; max: number }[] = [
    { label: "Steps", used: used.steps, max: budget.maxSteps },
    { label: "Tool calls", used: used.toolCalls, max: budget.maxToolCalls },
  ];
  if (payer === "credits") rows.push({ label: "Credits", used: used.credits, max: budget.maxCredits });
  return (
    <div className="panels grid-cols-3" role="group" aria-label="Budget used">
      {rows.map((r) => (
        <div key={r.label} className="flex flex-col gap-1.5 p-3.5 sm:p-4">
          <span className="text-sm text-muted">{r.label}</span>
          <span className="text-ink">
            <span className="measured text-xl">{r.used}</span>
            <span className="measured text-sm text-muted"> / {r.max}</span>
          </span>
          <span aria-hidden className="h-1 overflow-hidden rounded-full bg-faint">
            <span className="block h-full origin-left bg-cool transition-transform duration-500" style={{ transform: `scaleX(${r.max ? Math.min(1, r.used / r.max) : 0})` }} />
          </span>
        </div>
      ))}
      {payer === "byok" && (
        <div className="flex flex-col gap-1.5 p-3.5 sm:p-4">
          <span className="text-sm text-muted">Credits</span>
          <span className="text-ink">Your provider</span>
          <span className="text-sm text-muted">
            <span className="measured">0</span> credits
          </span>
        </div>
      )}
    </div>
  );
}

function CancelControl({ id, onDone }: { id: string; onDone: () => Promise<unknown> }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const yes = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (confirming) yes.current?.focus();
  }, [confirming]);

  if (!confirming)
    return (
      <button type="button" onClick={() => setConfirming(true)} className="btn self-start">
        Cancel the run
      </button>
    );
  return (
    <div className="flex flex-col gap-3 rounded-[var(--radius-pill)] border border-line bg-faint p-4">
      <p>Stop this run? You pay for what it used so far; the rest comes back. Documents it drafted stay here.</p>
      {error && <p role="alert" className="text-bad">{error}</p>}
      <div className="flex flex-wrap gap-3">
        <button
          ref={yes}
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setError(null);
            const r = await cancelRun(id);
            if (!r.ok && r.status !== 409) {
              setError(errorFor(r.status, r.error || "It couldn't be cancelled just now. Try again."));
              setBusy(false);
              return;
            }
            await onDone();
            setConfirming(false);
            setBusy(false);
          }}
          className="btn"
        >
          {busy ? "Stopping" : "Stop the run"}
        </button>
        <button type="button" disabled={busy} onClick={() => setConfirming(false)} className="btn">
          Keep it running
        </button>
      </div>
    </div>
  );
}

// A finished run says how it finished, what it cost and what it left behind.
function Outcome({ view }: { view: View }) {
  const { run, artifacts, events } = view;
  const last = [...events].reverse().find((e) => e.event.type === "status" && e.event.status === run.status)?.event;
  const reason = last?.type === "status" ? last.reason : undefined;
  const paid = run.payer === "byok" ? "It ran on your own AI provider, so it cost 0 credits." : run.used.credits >= run.budget.maxCredits
        ? `It used all ${credits(run.budget.maxCredits)} it held.`
        : `It used ${credits(run.used.credits)}; the rest of the ${credits(run.budget.maxCredits)} held came back.`;
  const kept = artifacts.length ? `${artifacts.length === 1 ? "One document is" : `${artifacts.length} documents are`} kept on this run.` : "It didn't keep any documents.";

  const copy: Record<string, { title: string; body: string[]; tone: string }> = {
    done: { title: "Finished", body: [reason ?? "The run finished.", paid], tone: "border-l-ok" },
    out_of_budget: { title: "Stopped at its budget", body: [reason ?? limitHit(run.budget, run.used, run.payer) ?? "It reached a limit on its budget.", kept, paid], tone: "border-l-bad" },
    failed: { title: "It couldn't finish", body: [reason ?? "Something went wrong on our side.", kept, run.payer === "byok" ? "Nothing was charged." : `You paid for what it used: ${credits(run.used.credits)}. The rest came back.`], tone: "border-l-bad" },
    cancelled: { title: "Cancelled", body: [reason ?? "The run was cancelled.", kept, paid], tone: "border-l-line-2" },
  };
  const c = copy[run.status];
  if (!c) return null;
  const limit = run.status === "out_of_budget" ? limitHit(run.budget, run.used, run.payer) : null;

  return (
    <section aria-labelledby="outcome-title" className={`mt-8 flex flex-col gap-3 rounded-[var(--radius-card)] border border-line border-l-4 bg-surface p-5 sm:p-6 ${c.tone}`}>
      <h2 id="outcome-title" className="text-xl">
        {c.title}
      </h2>
      {c.body.map((line, i) => (
        <p key={i} className="max-w-[68ch] text-ink-2">
          {line}
        </p>
      ))}
      {limit && reason && <p className="max-w-[68ch] text-sm text-muted">{limit}</p>}
      {run.status !== "done" && (
        <Link href={`/agent/runs?task=${encodeURIComponent(run.task.slice(0, 500))}${run.slug ? `&slug=${encodeURIComponent(run.slug)}` : ""}`} className="btn mt-1 self-start">
          Start again with this task
        </Link>
      )}
      {run.finishedAt && (
        <p className="text-sm text-muted">
          Ended <span className="measured">{when(run.finishedAt)}</span>
        </p>
      )}
    </section>
  );
}

