"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { AgentEvent } from "@/lib/agent/pipeline";
import { ConfirmStart, NoApp, ResearchView, type StageState } from "@/components/generate/research-view";
import { hasStart, clearStart, saveRun, loadRun, clearRun, type SavedRun } from "@/lib/start-intent";

// Dev-only state previews (?preview=running|done|failed|cached|confirm|lookup), fed by fake
// client-side events. Production builds ignore the parameter entirely.
// The preview module is only loaded in development, so its fake data never ships.
const PreviewRun = process.env.NODE_ENV !== "production" ? dynamic(() => import("./preview").then((m) => m.PreviewRun)) : null;

export function GenerateRun() {
  const params = useSearchParams();
  const preview = PreviewRun ? params.get("preview") : null;
  if (PreviewRun && preview) return <PreviewRun app={params.get("app")?.trim() || "Loom"} state={preview} />;
  return <LiveRun />;
}

function LiveRun() {
  const app = useSearchParams().get("app")?.trim() ?? "";
  const router = useRouter();
  const started = useRef(false);
  // Stops polling when the visitor leaves the page (survives React's dev-mode remount).
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const [stages, setStages] = useState<Record<string, StageState>>({});
  const [searches, setSearches] = useState<string[]>([]);
  const [reads, setReads] = useState<{ title: string; url: string }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [finished, setFinished] = useState(false);
  const [cachedHit, setCachedHit] = useState(false);
  const [gate, setGate] = useState<{ kind: "signin" } | { kind: "credits"; message: string } | null>(null);

  // Only start automatically when the visit came from our own pages. A link from another site
  // asks for a click first, so other sites can't trigger paid research on visitors' behalf.
  const [confirmed, setConfirmed] = useState(false);
  const [sameSite, setSameSite] = useState<boolean | null>(null);
  // A run this tab already started (the page was reloaded mid-run): follow it, don't start another.
  const [saved, setSaved] = useState<SavedRun | null | undefined>(undefined);
  useEffect(() => {
    setSameSite(hasStart(app));
    setSaved(loadRun(app));
  }, [app]);

  useEffect(() => {
    if (!app || started.current || sameSite === null || saved === undefined || (!saved && !sameSite && !confirmed)) return;
    started.current = true;
    clearStart();
    const t0 = saved?.t0 ?? Date.now();
    const timer = setInterval(() => setElapsed(Math.round((Date.now() - t0) / 1000)), 1000);
    let runId = saved?.runId ?? null;
    let settled = false;

    const handle = (e: AgentEvent) => {
      if (e.type === "run") {
        runId = e.runId;
        saveRun(app, e.runId, t0);
      }
      if (e.type === "stage") setStages((s) => ({ ...s, [e.stage]: { status: e.status, detail: e.detail } }));
      if (e.type === "search") setSearches((s) => [...s, e.query]);
      if (e.type === "read") setReads((r) => [...r, { title: e.title, url: e.url }]);
      if (e.type === "error") {
        settled = true;
        clearRun();
        setError(e.message);
      }
      if (e.type === "done") {
        settled = true;
        clearRun();
        setFinished(true);
        router.replace(`/guides/${e.slug}`);
      }
    };

    // Follows a run from the database: after a reload, or if the live stream drops.
    const follow = async (id: string) => {
      while (alive.current) {
        const res = await fetch(`/api/generate?run=${id}`, { cache: "no-store" }).catch(() => null);
        if (res && res.status !== 200 && res.status < 500) {
          clearRun();
          return setError("This run can't be found any more. If it finished, the guide is under Recently generated on the home page.");
        }
        const run = res?.ok ? ((await res.json()) as { status: string; slug: string | null; progress: Record<string, unknown> }) : null;
        if (run) {
          const { error: failure, ...progress } = run.progress;
          setStages(progress as Record<string, StageState>);
          if ((run.status === "done" || run.status === "cached") && run.slug) return handle({ type: "done", slug: run.slug, cached: run.status === "cached" });
          if (run.status === "failed" || run.status === "rejected") {
            return handle({ type: "error", message: typeof failure === "string" ? failure : "The investigation failed before finishing. Try again in a minute." });
          }
        }
        await new Promise((r) => setTimeout(r, 2500));
      }
    };

    (async () => {
      if (runId) {
        await follow(runId);
        return clearInterval(timer);
      }
      try {
        const res = await fetch("/api/generate", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ app }),
        });
        if (!res.headers.get("content-type")?.includes("text/event-stream")) {
          const body = await res.json().catch(() => ({}));
          if (body.slug) {
            setCachedHit(true);
            return handle({ type: "done", slug: body.slug, cached: true });
          }
          // Accounts switched on: new research needs sign-in (401) and credits (402).
          if (res.status === 401) return setGate({ kind: "signin" });
          if (res.status === 402) return setGate({ kind: "credits", message: body.error ?? "You're out of credits." });
          return setError(body.error ?? "Something went wrong. Try again.");
        }
        const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
        let buffer = "";
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += value;
          const events = buffer.split("\n\n");
          buffer = events.pop() ?? "";
          for (const chunk of events) {
            if (chunk.startsWith("data: ")) handle(JSON.parse(chunk.slice(6)));
          }
        }
        // The stream closed without a result (a proxy cut it): the run is still going on the server.
        if (!settled && runId && alive.current) await follow(runId);
      } catch {
        // The stream dropped, but the run keeps going on the server: follow it from there.
        if (runId && alive.current) await follow(runId);
        else setError("The connection dropped. If the agent finished, the guide will appear in Recently generated on the home page.");
      } finally {
        clearInterval(timer);
      }
    })();
    return () => clearInterval(timer);
  }, [app, router, sameSite, saved, confirmed]);

  if (app && sameSite === false && saved === null && !confirmed) {
    return <ConfirmStart app={app} onStart={() => setConfirmed(true)} />;
  }

  if (!app) return <NoApp />;

  if (gate) {
    const next = `/generate?app=${encodeURIComponent(app)}`;
    return (
      <section role="alert" className="mx-auto max-w-xl py-20">
        <p className="font-mono text-xs tracking-wide text-muted uppercase">Research a new app · {app}</p>
        {gate.kind === "signin" ? (
          <>
            <h1 className="mt-3 text-3xl tracking-tight">Sign in to research {app}</h1>
            <p className="mt-3 text-muted">Every guide stays free to read. Researching a new app uses the AI, which needs an account; new accounts start with free credits.</p>
            <Link href={`/signin?next=${encodeURIComponent(next)}`} className="btn btn-primary mt-6">
              Sign in
            </Link>
          </>
        ) : (
          <>
            <h1 className="mt-3 text-3xl tracking-tight">You&rsquo;re out of credits</h1>
            <p className="mt-3 text-muted">{gate.message.replace(/^You're out of credits\.\s*/, "")}</p>
            <p className="mt-2 text-muted">
              Add your own AI provider on your <Link href="/account" className="underline">account page</Link> and research costs no credits.
            </p>
            <Link href="/" className="btn mt-6">
              Browse existing guides
            </Link>
          </>
        )}
      </section>
    );
  }

  return <ResearchView app={app} stages={stages} searches={searches} reads={reads} error={error} elapsed={elapsed} finished={finished} cachedHit={cachedHit} />;
}
