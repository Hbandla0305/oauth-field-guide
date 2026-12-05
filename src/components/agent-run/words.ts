import type { Budget, RiskClass, RunStatus, Used } from "@/lib/harness/types";

// Plain words for what the harness records. Tool names are the registry's snake_case names.
const TOOL_WORDS: Record<string, string> = {
  lookup_guide: "Looked up the guide",
  estimate_wait: "Estimated the review wait",
  read_provider_page: "Read a provider page",
  check_redirect_uri: "Checked a redirect URI",
  draft_document: "Drafted a document",
  request_user_input: "Asked you a question",
  demo_irreversible: "Test send",
};

export function toolWords(name: string): string {
  if (TOOL_WORDS[name]) return TOOL_WORDS[name];
  const s = name.replace(/_/g, " ").trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export const RISK_WORDS: Record<RiskClass, { label: string; detail: string }> = {
  read: { label: "Read", detail: "Looks something up. Changes nothing." },
  draft: { label: "Draft", detail: "Writes a document and keeps it on this run." },
  verify: { label: "Verify", detail: "Probes a public endpoint without secrets." },
  act: { label: "Act", detail: "Changes something in your provider account. Needs your yes." },
  irreversible: { label: "Irreversible", detail: "Sends, submits or publishes. Needs your yes and is never retried." },
};

export const STATUS_WORDS: Record<RunStatus, string> = {
  queued: "Queued",
  running: "Running",
  waiting_approval: "Waiting for you",
  waiting_external: "Waiting on the provider",
  done: "Done",
  failed: "Failed",
  cancelled: "Cancelled",
  out_of_budget: "Out of budget",
};

export const DOC_KINDS: Record<string, string> = {
  privacy_policy: "Privacy policy",
  terms: "Terms",
  scope_justification: "Scope justification",
  demo_video_script: "Demo video script",
  review_pack: "Review pack",
  support_email: "Support email",
};

export function kindWords(kind: string): string {
  return DOC_KINDS[kind] ?? toolWords(kind);
}

export const credits = (n: number) => `${n} credit${n === 1 ? "" : "s"}`;

// Which limit a stopped run ran into, read from what it used against its budget.
export function limitHit(budget: Budget, used: Used, payer: "credits" | "byok"): string | null {
  if (used.steps >= budget.maxSteps) return `It used all ${budget.maxSteps} steps.`;
  if (used.toolCalls >= budget.maxToolCalls) return `It used all ${budget.maxToolCalls} tool calls.`;
  if (payer === "credits" && used.credits >= budget.maxCredits) return `It used all ${credits(budget.maxCredits)} it was allowed.`;
  if (used.usd >= budget.maxUsd) return payer === "byok" ? "It reached the spending cap for your own AI key." : "It reached its spending cap.";
  return null;
}

const DATE = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export function when(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : DATE.format(d);
}
