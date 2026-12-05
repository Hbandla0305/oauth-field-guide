"use client";

import type { Payer, RunStatus, RunView, Used } from "@/lib/harness/types";

// One way for the run pages to talk to /api/agent/** and /api/credits. With
// NEXT_PUBLIC_AGENT_MOCK=1 (development only) the calls go to the scripted runs in ./mock instead,
// so the screens can be built and checked without a database or an AI provider.
export const MOCK = process.env.NEXT_PUBLIC_AGENT_MOCK === "1";

export type ApiResult<T> = { ok: true; status: number; data: T } | { ok: false; status: number; error: string };

export type RunSummary = {
  id: string;
  status: RunStatus;
  task: string;
  slug: string | null;
  used: Used;
  payer: Payer;
  createdAt: string;
  finishedAt: string | null;
};

// GET /api/agent/runs. `quoteCredits` is what a new run would hold with the default budget.
export type RunList = { runs: RunSummary[]; quoteCredits?: number };

export type CreditsInfo = { balance: number; byok: { active: boolean; provider: string | null; providers?: string[] } | null };

export type Artifact = { id: string; kind: string; title: string; body: string; mime?: string; createdAt?: string };

export async function api<T>(path: string, init?: { method?: "GET" | "POST"; body?: unknown; signal?: AbortSignal }): Promise<ApiResult<T>> {
  // Inlined at build time, so production bundles drop the mock entirely.
  if (process.env.NEXT_PUBLIC_AGENT_MOCK === "1") {
    const { mockFetch } = await import("./mock");
    return mockFetch<T>(path, init);
  }
  try {
    const res = await fetch(path, {
      method: init?.method ?? "GET",
      headers: init?.body === undefined ? undefined : { "content-type": "application/json" },
      body: init?.body === undefined ? undefined : JSON.stringify(init.body),
      cache: "no-store",
      signal: init?.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, status: res.status, error: typeof data?.error === "string" ? data.error : "" };
    return { ok: true, status: res.status, data: data as T };
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") throw e;
    return { ok: false, status: 0, error: "" };
  }
}

export const getRun = (id: string, after?: number) => api<RunView>(`/api/agent/runs/${encodeURIComponent(id)}${after !== undefined ? `?after=${after}` : ""}`);
export const advanceRun = (id: string) => api<RunView>(`/api/agent/runs/${encodeURIComponent(id)}/advance`, { method: "POST" });
export const cancelRun = (id: string) => api<unknown>(`/api/agent/runs/${encodeURIComponent(id)}/cancel`, { method: "POST" });
export const decide = (id: string, approvalId: string, body: { decision: "approve" | "reject"; input?: object }) =>
  api<unknown>(`/api/agent/runs/${encodeURIComponent(id)}/approvals/${encodeURIComponent(approvalId)}`, { method: "POST", body });
export const getArtifact = (id: string, artifactId: string) =>
  api<{ artifact: Artifact }>(`/api/agent/runs/${encodeURIComponent(id)}/artifacts/${encodeURIComponent(artifactId)}`);

export function signInHref(next: string) {
  return `/signin?next=${encodeURIComponent(next)}`;
}
