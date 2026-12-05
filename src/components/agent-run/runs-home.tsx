"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, type CreditsInfo, type RunList } from "./api";
import { Notice, SignInPrompt, StatusChip, errorFor, useSignedIn } from "./parts";
import { StartForm, type ProviderOption } from "./start-form";
import { when } from "./words";

// /agent/runs: start a task, and every run so far.
export function RunsHome({ providers, initialSlug, initialTask }: { providers: ProviderOption[]; initialSlug?: string; initialTask?: string }) {
  const signedIn = useSignedIn();
  const [list, setList] = useState<RunList | null>(null);
  const [listError, setListError] = useState<{ status: number; message: string } | null>(null);
  const [creditsInfo, setCreditsInfo] = useState<CreditsInfo | null>(null);

  useEffect(() => {
    if (signedIn !== "in") return;
    let live = true;
    api<RunList>("/api/agent/runs").then((r) => {
      if (!live) return;
      if (r.ok) setList(r.data);
      else setListError({ status: r.status, message: errorFor(r.status, "Your runs are unavailable right now. Try again in a minute.") });
    });
    api<CreditsInfo>("/api/credits").then((r) => live && r.ok && setCreditsInfo(r.data));
    return () => {
      live = false;
    };
  }, [signedIn]);

  const names = new Map(providers.map((p) => [p.slug, p.name]));
  const out = signedIn === "out" || listError?.status === 401;

  return (
    <main className="mx-auto max-w-[1360px] px-5 pt-14 pb-24 sm:px-8 lg:pt-20">
      <div className="flex max-w-[720px] flex-col gap-3">
        <h1 className="text-[clamp(2.25rem,4vw,3.5rem)] leading-[1.04]">Your agent runs</h1>
        <p className="max-w-[58ch] text-lg text-ink-2">Give the agent a task. It reads, checks and drafts on its own, and stops to ask you before anything is sent or changed.</p>
      </div>

      {out ? (
        <div className="mt-10">
          <SignInPrompt next="/agent/runs" title="Sign in to give the agent a task" detail="Runs are saved to your account, so you can leave and come back to one. New accounts start with free credits." />
        </div>
      ) : (
        <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-12">
          <div className="panels self-start">
            {signedIn === "pending" ? <div className="h-[34rem]" aria-hidden /> : <StartForm providers={providers} initialSlug={initialSlug} initialTask={initialTask} quote={list?.quoteCredits ?? null} creditsInfo={creditsInfo} />}
          </div>

          <section aria-labelledby="runs-title" className="flex flex-col gap-4">
            <h2 id="runs-title" className="text-2xl">
              Runs so far
            </h2>
            {listError ? (
              <Notice tone="bad">{listError.message}</Notice>
            ) : !list ? (
              <div className="panels" aria-busy="true" aria-label="Loading your runs">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="h-[5.5rem]" />
                ))}
              </div>
            ) : list.runs.length === 0 ? (
              <Notice>No runs yet. Your first one shows up here as soon as it starts.</Notice>
            ) : (
              <ul className="panels">
                {list.runs.map((r) => (
                  <li key={r.id}>
                    <Link href={`/agent/runs/${encodeURIComponent(r.id)}`} className="sweep flex flex-col gap-2 p-5 sm:flex-row sm:items-start sm:gap-5">
                      <StatusChip status={r.status} className="self-start" />
                      <span className="flex min-w-0 flex-1 flex-col gap-1">
                        <span className="line-clamp-2 font-medium text-ink">{r.task}</span>
                        <span className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
                          {r.slug && <span>{names.get(r.slug) ?? r.slug}</span>}
                          <span>
                            Started <span className="measured">{when(r.createdAt)}</span>
                          </span>
                          <span>
                            {r.payer === "byok" ? (
                              "On your AI provider"
                            ) : (
                              <>
                                <span className="measured">{r.used.credits}</span> {r.used.credits === 1 ? "credit" : "credits"} used
                              </>
                            )}
                          </span>
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
