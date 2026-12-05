"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { api, signInHref, type CreditsInfo } from "./api";
import { credits } from "./words";

export type ProviderOption = { slug: string; name: string };

const MAX = 2000;
const EXAMPLES = ["Draft the scope justification for gmail.send", "Check my Slack redirect URI", "Plan my Google verification for gmail.readonly"];

type Problem = { kind: "signin" } | { kind: "credits"; message: string } | { kind: "text"; message: string };

// Task box, optional provider and the most it can cost, shown before anything starts.
export function StartForm({ providers, initialSlug, initialTask, quote, creditsInfo }: { providers: ProviderOption[]; initialSlug?: string; initialTask?: string; quote: number | null; creditsInfo: CreditsInfo | null }) {
  const router = useRouter();
  const [task, setTask] = useState((initialTask ?? "").slice(0, MAX));
  const [slug, setSlug] = useState(initialSlug && providers.some((p) => p.slug === initialSlug) ? initialSlug : "");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const ids = { task: useId(), count: useId(), provider: useId(), quote: useId() };

  const byok = creditsInfo?.byok?.active === true;
  const quoteLine = byok
    ? "Runs on your own AI provider: 0 credits."
    : quote !== null
      ? `Up to ${credits(quote)}. You pay for what it uses; the rest comes back.`
      : "Credits are held up to the run's budget. You pay for what it uses; the rest comes back.";
  const short = !byok && quote !== null && creditsInfo !== null && creditsInfo.balance < quote;

  async function start(e: React.FormEvent) {
    e.preventDefault();
    const text = task.trim();
    if (!text || busy) return;
    setBusy(true);
    setProblem(null);
    const res = await api<{ id: string; quoteCredits: number }>("/api/agent/runs", { method: "POST", body: { task: text, ...(slug ? { slug } : {}) } });
    if (res.ok) {
      router.push(`/agent/runs/${encodeURIComponent(res.data.id)}`);
      return;
    }
    setBusy(false);
    if (res.status === 401) setProblem({ kind: "signin" });
    else if (res.status === 402) setProblem({ kind: "credits", message: res.error || "You're out of credits." });
    else if (res.status === 429) setProblem({ kind: "text", message: "You've started a lot of runs just now. Wait a minute and try again." });
    else if (res.status === 503) setProblem({ kind: "text", message: "Couldn't read your saved AI provider key just now. Nothing was charged." });
    else if (res.status === 0) setProblem({ kind: "text", message: "The connection dropped. Nothing was charged. Try again." });
    else setProblem({ kind: "text", message: res.error || "The run couldn't start. Nothing was charged." });
  }

  return (
    <form onSubmit={start} className="flex flex-col gap-5 p-6 sm:p-7" aria-describedby={ids.quote}>
      <h2 className="text-2xl">Give it a task</h2>
      <div className="flex flex-col gap-2">
        <label htmlFor={ids.task} className="font-medium">
          What should it do?
        </label>
        <textarea
          ref={box}
          id={ids.task}
          value={task}
          onChange={(e) => setTask(e.target.value.slice(0, MAX))}
          maxLength={MAX}
          rows={4}
          required
          aria-describedby={ids.count}
          placeholder="Say what you need and for which app, as you would to a colleague."
          className="w-full resize-y rounded-[var(--radius-pill)] border border-line-2 bg-surface px-3 py-2.5 text-[0.9375rem] leading-relaxed placeholder:text-muted focus:border-ink focus:outline-none"
        />
        <p id={ids.count} className="text-right text-sm text-muted">
          <span className="measured">{task.length}</span> of <span className="measured">{MAX}</span> characters
        </p>
      </div>

      <div className="flex flex-col gap-2">
        <p className="text-sm text-muted" id={`${ids.task}-examples`}>
          Or start from an example
        </p>
        <ul aria-labelledby={`${ids.task}-examples`} className="flex flex-wrap gap-2">
          {EXAMPLES.map((ex) => (
            <li key={ex}>
              <button
                type="button"
                onClick={() => {
                  setTask(ex);
                  box.current?.focus();
                }}
                className="min-h-9 rounded-[var(--radius-pill)] border border-line bg-surface px-3 text-left text-sm text-ink-2 hover:border-line-2 hover:text-ink"
              >
                {ex}
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor={ids.provider} className="font-medium">
          Provider <span className="font-normal text-muted">(optional)</span>
        </label>
        <select
          id={ids.provider}
          value={slug}
          onChange={(e) => setSlug(e.target.value)}
          className="min-h-11 w-full rounded-[var(--radius-pill)] border border-line-2 bg-surface px-3 text-[0.9375rem] focus:border-ink focus:outline-none"
        >
          <option value="">Any, or named in the task</option>
          {providers.map((p) => (
            <option key={p.slug} value={p.slug}>
              {p.name}
            </option>
          ))}
        </select>
        <p className="text-sm text-muted">With a provider picked, it starts from that guide.</p>
      </div>

      <div className="flex flex-col gap-3 border-t border-line pt-5">
        <p id={ids.quote} className={byok ? "text-cool" : "text-ink-2"}>
          {quoteLine}
        </p>
        {short && (
          <p className="text-sm text-muted">
            You have <span className="measured">{creditsInfo!.balance}</span> {creditsInfo!.balance === 1 ? "credit" : "credits"}. A run holds the full amount while it works.{" "}
            <Link href="/pricing" className="text-ink underline underline-offset-2">
              Get more credits
            </Link>
          </p>
        )}
        {problem && (
          <div role="alert" className="rounded-[var(--radius-pill)] border border-bad bg-bad-soft px-4 py-3 text-[0.9375rem] text-ink">
            {problem.kind === "signin" ? (
              <>
                Your session ended.{" "}
                <Link href={signInHref("/agent/runs")} className="underline underline-offset-2">
                  Sign in again
                </Link>{" "}
                to start the run.
              </>
            ) : problem.kind === "credits" ? (
              <>
                {problem.message} Nothing was charged.{" "}
                <Link href="/pricing" className="underline underline-offset-2">
                  See pricing
                </Link>{" "}
                or{" "}
                <Link href="/account" className="underline underline-offset-2">
                  add your own AI key
                </Link>
                .
              </>
            ) : (
              problem.message
            )}
          </div>
        )}
        <button type="submit" disabled={busy || !task.trim()} className="btn btn-primary self-start">
          {busy ? "Starting" : "Start the run"}
        </button>
      </div>
    </form>
  );
}
