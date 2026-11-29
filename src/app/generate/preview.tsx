"use client";

import { useEffect, useState } from "react";
import type { AgentEvent } from "@/lib/agent/pipeline";
import { ConfirmStart, ResearchView, type PageRead, type StageState } from "@/components/generate/research-view";

// Development only: plays a fake run through the research screen so its states can be checked
// without spending on a real one. Nothing here calls the API.
function script(app: string): [delayMs: number, AgentEvent][] {
  const site = `${app.toLowerCase().replace(/[^a-z0-9]+/g, "")}.com`;
  return [
    [600, { type: "stage", stage: "screen", status: "active" }],
    [1800, { type: "stage", stage: "screen", status: "done", detail: app }],
    [300, { type: "stage", stage: "probe", status: "active" }],
    [2200, { type: "stage", stage: "probe", status: "done", detail: "No public OAuth discovery document" }],
    [300, { type: "stage", stage: "research", status: "active" }],
    [1400, { type: "search", query: `${app} OAuth app developer docs` }],
    [2600, { type: "search", query: `${app} API scopes app review` }],
    [2400, { type: "read", title: `${app} developer platform overview`, url: `https://dev.${site}/docs` }],
    [1600, { type: "read", title: "OAuth 2.0 authorization code flow", url: `https://dev.${site}/docs/oauth` }],
    [1500, { type: "read", title: "Scopes reference", url: `https://dev.${site}/docs/scopes` }],
    [1700, { type: "read", title: "Publishing your app to the marketplace", url: `https://support.${site}/hc/articles/app-review` }],
    [1200, { type: "stage", stage: "research", status: "done", detail: "Read 4 pages" }],
    [300, { type: "stage", stage: "attempt", status: "active" }],
    [3000, { type: "stage", stage: "attempt", status: "done", detail: "Authorize endpoint; Token endpoint; Developer portal" }],
    [300, { type: "stage", stage: "gaps", status: "active" }],
    [2200, { type: "search", query: `${app} refresh token expiry` }],
    [2000, { type: "read", title: "Token lifetimes and rotation", url: `https://dev.${site}/docs/tokens` }],
    [2400, { type: "stage", stage: "gaps", status: "done", detail: "Read 1 more page and updated the guide" }],
    [300, { type: "stage", stage: "links", status: "active" }],
    [2200, { type: "stage", stage: "links", status: "done", detail: "6 of 6 cited sources resolve" }],
    [300, { type: "stage", stage: "audit", status: "active" }],
    [2600, { type: "stage", stage: "audit", status: "done", detail: "Downgraded 2 claims" }],
    [300, { type: "stage", stage: "save", status: "active" }],
    [1400, { type: "stage", stage: "save", status: "done" }],
  ];
}

const FAILED = "The investigation failed before finishing. Try again in a minute.";

export function PreviewRun({ app, state }: { app: string; state: string }) {
  const [stages, setStages] = useState<Record<string, StageState>>({});
  const [searches, setSearches] = useState<string[]>([]);
  const [reads, setReads] = useState<PageRead[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [confirmed, setConfirmed] = useState(false);

  useEffect(() => {
    if (state === "lookup" || state === "cached" || (state === "confirm" && !confirmed)) return;
    const events = script(app);
    // "done" and "failed" jump straight to the end, then settle.
    const instant = state === "done" || state === "failed";
    const cut = state === "failed" ? events.findIndex(([, e]) => e.type === "stage" && e.stage === "attempt" && e.status === "active") + 1 : events.length;
    const apply = (e: AgentEvent) => {
      if (e.type === "stage") setStages((s) => ({ ...s, [e.stage]: { status: e.status, detail: e.detail } }));
      if (e.type === "search") setSearches((s) => [...s, e.query]);
      if (e.type === "read") setReads((r) => [...r, { title: e.title, url: e.url }]);
    };
    const timers: ReturnType<typeof setTimeout>[] = [];
    const t0 = Date.now();
    const tick = setInterval(() => setElapsed(Math.round((Date.now() - t0) / 1000) + (instant ? 96 : 0)), 1000);
    let at = 0;
    events.slice(0, cut).forEach(([delay, e]) => {
      at += instant ? 40 : delay;
      timers.push(setTimeout(() => apply(e), at));
    });
    timers.push(
      setTimeout(() => {
        if (state === "failed") setError(FAILED);
        else setFinished(true);
        clearInterval(tick);
      }, at + 800),
    );
    return () => {
      timers.forEach(clearTimeout);
      clearInterval(tick);
    };
  }, [app, state, confirmed]);

  if (state === "confirm" && !confirmed) return <ConfirmStart app={app} onStart={() => setConfirmed(true)} />;
  return <ResearchView app={app} stages={stages} searches={searches} reads={reads} error={error} elapsed={elapsed} finished={finished} cachedHit={state === "cached"} />;
}
