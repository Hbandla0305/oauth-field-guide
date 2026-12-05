"use client";

import Link from "next/link";
import type { RiskClass, RunStatus } from "@/lib/harness/types";
import { authClient } from "@/lib/auth-client";
import { MOCK, signInHref } from "./api";
import { RISK_WORDS, STATUS_WORDS } from "./words";

// Signed in, signed out, or still asking. Mock mode is always signed in (no auth server to ask).
export function useSignedIn(): "pending" | "in" | "out" {
  const { data, isPending } = authClient.useSession();
  if (MOCK) return "in";
  if (isPending) return "pending";
  return data?.user ? "in" : "out";
}

const STATUS_STYLE: Record<RunStatus, string> = {
  queued: "border-line-2 text-muted",
  running: "border-cool bg-cool-soft text-cool",
  waiting_approval: "border-person bg-accent-soft text-ink",
  waiting_external: "border-cool text-cool",
  done: "border-ok bg-ok-soft text-ok",
  failed: "border-bad bg-bad-soft text-bad",
  cancelled: "border-line-2 text-muted",
  out_of_budget: "border-bad text-bad",
};

export function StatusChip({ status, className }: { status: RunStatus; className?: string }) {
  return (
    <span className={`inline-flex min-h-7 shrink-0 items-center gap-1.5 rounded-[var(--radius-pill)] border px-2.5 text-sm whitespace-nowrap ${STATUS_STYLE[status]} ${className ?? ""}`}>
      <StatusGlyph status={status} />
      {STATUS_WORDS[status]}
    </span>
  );
}

function StatusGlyph({ status }: { status: RunStatus }) {
  const common = { viewBox: "0 0 12 12", className: "size-3", fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round" as const, "aria-hidden": true };
  if (status === "done")
    return (
      <svg {...common}>
        <path d="M2.5 6.25l2.25 2.25L9.5 3.5" />
      </svg>
    );
  if (status === "failed" || status === "out_of_budget")
    return (
      <svg {...common}>
        <path d="M3 3l6 6M9 3L3 9" />
      </svg>
    );
  if (status === "cancelled")
    return (
      <svg {...common}>
        <path d="M3 6h6" />
      </svg>
    );
  if (status === "waiting_approval" || status === "waiting_external")
    return (
      <svg {...common}>
        <circle cx="6" cy="6" r="4.25" />
        <path d="M6 3.75V6l1.5 1" />
      </svg>
    );
  return (
    <svg {...common}>
      <circle cx="6" cy="6" r="2.25" fill="currentColor" stroke="none" />
    </svg>
  );
}

// Five risk classes, told apart by shape and weight as well as colour. Restrained on purpose: the
// approval card, not the chip, is what asks for attention.
const RISK_STYLE: Record<RiskClass, string> = {
  read: "border-line-2 text-muted",
  draft: "border-line-2 bg-faint text-ink-2",
  verify: "border-cool text-cool",
  act: "border-ink-2 text-ink",
  irreversible: "border-ink bg-ink text-paper",
};

export function RiskChip({ risk }: { risk: RiskClass }) {
  const w = RISK_WORDS[risk];
  return (
    <span title={w.detail} className={`inline-flex min-h-6 items-center gap-1 rounded-[4px] border px-1.5 text-xs whitespace-nowrap ${RISK_STYLE[risk]}`}>
      {(risk === "act" || risk === "irreversible") && (
        <svg viewBox="0 0 12 12" className="size-3" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden>
          {risk === "act" ? <path d="M6 2v5M6 9.5v.5" /> : <path d="M3.5 5.5V4a2.5 2.5 0 0 1 5 0v1.5M2.75 5.5h6.5v4.25h-6.5z" />}
        </svg>
      )}
      {w.label}
      <span className="sr-only">: {w.detail}</span>
    </span>
  );
}

export function SignInPrompt({ next, title, detail }: { next: string; title: string; detail: string }) {
  return (
    <div className="panels max-w-xl">
      <div className="flex flex-col gap-4 p-6 sm:p-7">
        <h2 className="text-2xl">{title}</h2>
        <p className="text-muted">{detail}</p>
        <Link href={signInHref(next)} className="btn btn-primary self-start">
          Sign in
        </Link>
      </div>
    </div>
  );
}

export function Notice({ tone = "plain", children }: { tone?: "plain" | "bad"; children: React.ReactNode }) {
  return (
    <div role={tone === "bad" ? "alert" : "status"} className={`rounded-[var(--radius-pill)] border px-4 py-3 text-[0.9375rem] ${tone === "bad" ? "border-bad bg-bad-soft text-ink" : "border-line bg-surface text-muted"}`}>
      {children}
    </div>
  );
}

// Unavailable here: the session or the run is missing for a reason the person can act on.
export function errorFor(status: number, fallback: string): string {
  if (status === 401) return "Your session ended. Sign in again to continue.";
  if (status === 403 || status === 404) return "This run doesn't exist, or it belongs to another account.";
  if (status === 429) return "That's a lot of requests at once. Wait a minute and try again.";
  if (status === 0) return "The connection dropped. Check your network and try again.";
  return fallback;
}
