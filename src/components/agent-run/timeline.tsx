"use client";

import Link from "next/link";
import type { RunEvent, RunView } from "@/lib/harness/types";
import { TextShimmer } from "@/components/ui/text-shimmer";
import { RiskChip } from "./parts";
import { STATUS_WORDS, kindWords, toolWords } from "./words";

type Call = Extract<RunEvent, { type: "tool_call" }>;
type Result = Extract<RunEvent, { type: "tool_result" }>;
type Item =
  | { seq: number; kind: "event"; event: Exclude<RunEvent, Call | Result | { type: "budget" }> }
  | { seq: number; kind: "tool"; call: Call; result?: Result };

// A tool result joins the latest unanswered call to the same tool, so each call reads as one row.
function group(events: RunView["events"]): Item[] {
  const items: Item[] = [];
  let started = false;
  for (const { seq, event } of events) {
    if (event.type === "budget") continue;
    if (event.type === "tool_call") {
      items.push({ seq, kind: "tool", call: event });
      continue;
    }
    if (event.type === "tool_result") {
      const open = [...items].reverse().find((i): i is Extract<Item, { kind: "tool" }> => i.kind === "tool" && !i.result && i.call.tool === event.tool);
      if (open) open.result = event;
      else items.push({ seq, kind: "tool", call: { type: "tool_call", tool: event.tool, risk: "read", input: undefined, reason: "" }, result: event });
      continue;
    }
    if (event.type === "status") {
      // "Running" only matters the first time; waiting for approval is shown by the request itself.
      if (event.status === "running" || event.status === "queued") {
        if (started) continue;
        started = true;
      }
      if (event.status === "waiting_approval") continue;
    }
    items.push({ seq, kind: "event", event });
  }
  return items;
}

export function Timeline({ runId, events, fresh, live }: { runId: string; events: RunView["events"]; fresh: (seq: number) => boolean; live: boolean }) {
  const items = group(events);
  if (!items.length) return <p className="text-muted">Nothing has happened yet.</p>;
  return (
    <ol className="flex flex-col">
      {items.map((item, i) => {
        const last = i === items.length - 1;
        return (
          <li
            key={item.seq}
            // New events fade in once (CSS, so text is never left hidden); reduced motion turns it off.
            className={`relative grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-3 pb-7 last:pb-0 sm:grid-cols-[2rem_minmax(0,1fr)] sm:gap-x-4 ${fresh(item.seq) ? "motion-safe:animate-[fadein_360ms_var(--ease-out-expo)_backwards]" : ""}`}
          >
            {!last && <span aria-hidden className="absolute top-8 bottom-0 left-[0.875rem] w-px -translate-x-1/2 bg-line sm:left-4" />}
            <Marker item={item} />
            <div className="min-w-0 pt-0.5">{item.kind === "tool" ? <ToolRow call={item.call} result={item.result} pending={live && last} /> : <EventRow runId={runId} event={item.event} />}</div>
          </li>
        );
      })}
    </ol>
  );
}

function Marker({ item }: { item: Item }) {
  const person = item.kind === "event" && (item.event.type === "approval_requested" || item.event.type === "approval_decided");
  const status = item.kind === "event" && item.event.type === "status" ? item.event.status : null;
  const tone = person
    ? "border-person bg-accent-soft text-person"
    : status === "done"
      ? "border-ok bg-ok-soft text-ok"
      : status === "failed" || status === "out_of_budget"
        ? "border-bad bg-bad-soft text-bad"
        : status === "cancelled"
          ? "border-line-2 bg-surface text-muted"
          : "border-cool bg-cool-soft text-cool";
  return (
    <span aria-hidden className={`mt-0.5 flex size-7 items-center justify-center rounded-[var(--radius-pill)] border sm:size-8 ${tone}`}>
      <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        {item.kind === "tool" ? (
          <path d="M4 8h8M9 5l3 3-3 3" />
        ) : item.event.type === "plan" ? (
          <path d="M4 4.5h8M4 8h8M4 11.5h5" />
        ) : item.event.type === "model" ? (
          <path d="M3 4.5h10v6H7l-3 2.5v-2.5H3z" />
        ) : item.event.type === "artifact" ? (
          <path d="M4.5 2.5h5l2.5 2.5v8.5h-7.5zM9.5 2.5V5H12" />
        ) : person ? (
          <path d="M8 7a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM4 13c.5-2.2 2-3.5 4-3.5s3.5 1.3 4 3.5" />
        ) : status === "done" ? (
          <path d="M3.5 8.5l3 3 6-6.5" />
        ) : status === "failed" || status === "out_of_budget" || status === "cancelled" ? (
          <path d="M5 5l6 6M11 5l-6 6" />
        ) : (
          <circle cx="8" cy="8" r="2.5" fill="currentColor" stroke="none" />
        )}
      </svg>
    </span>
  );
}

function ToolRow({ call, result, pending }: { call: Call; result?: Result; pending: boolean }) {
  const raw = call.input !== undefined || result?.output !== undefined;
  return (
    <div className="flex flex-col gap-1.5">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="font-medium">{toolWords(call.tool)}</span>
        <RiskChip risk={call.risk} />
      </p>
      {call.reason && <p className="max-w-[68ch] text-[0.9375rem] text-ink-2">{call.reason}</p>}
      {result ? (
        <p className={`max-w-[68ch] text-[0.9375rem] ${result.ok ? "text-cool" : "text-bad"}`}>
          <span className="sr-only">{result.ok ? "Result: " : "Failed: "}</span>
          {!result.ok && <span aria-hidden>Didn&rsquo;t work. </span>}
          {result.summary}
        </p>
      ) : pending ? (
        <TextShimmer className="text-[0.9375rem]">Working on it</TextShimmer>
      ) : null}
      {raw && (
        <details className="group mt-1 text-sm">
          <summary className="inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-[4px] text-muted select-none hover:text-ink">
            <svg viewBox="0 0 12 12" className="size-3 transition-transform group-open:rotate-90" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
              <path d="M4.5 2.5L8 6l-3.5 3.5" />
            </svg>
            Raw input and output
          </summary>
          <div className="mt-2 flex flex-col gap-2">
            {call.input !== undefined && <Raw label="Input" value={call.input} />}
            {result?.output !== undefined && <Raw label="Output" value={result.output} />}
          </div>
        </details>
      )}
    </div>
  );
}

function Raw({ label, value }: { label: string; value: unknown }) {
  return (
    <div>
      <p className="mb-1 text-muted">{label}</p>
      <pre className="measured max-h-72 overflow-auto rounded-[var(--radius-pill)] border border-line bg-faint p-3 text-xs leading-relaxed whitespace-pre-wrap text-ink-2">{JSON.stringify(value, null, 2)}</pre>
    </div>
  );
}

function EventRow({ runId, event }: { runId: string; event: Extract<Item, { kind: "event" }>["event"] }) {
  switch (event.type) {
    case "plan":
      return (
        <div className="flex flex-col gap-1.5">
          <p className="font-medium">Plan</p>
          <p className="max-w-[68ch] text-[0.9375rem] whitespace-pre-wrap text-ink-2">{event.text}</p>
        </div>
      );
    case "model":
      return <p className="max-w-[68ch] whitespace-pre-wrap text-ink">{event.text}</p>;
    case "approval_requested":
      return (
        <p className="pt-1">
          <span className="font-medium">{event.preview.kind === "question" ? "Asked you" : "Asked for your yes"}: </span>
          <span className="text-ink-2">{event.preview.title}</span>
        </p>
      );
    case "approval_decided":
      return (
        <p className="pt-1 font-medium">
          {event.decision === "approved" ? "You said yes" : event.decision === "edited" ? "You said yes, with your edits" : "You said no"}
        </p>
      );
    case "artifact":
      return (
        <Link href={`/agent/runs/${encodeURIComponent(runId)}/artifacts/${encodeURIComponent(event.artifactId)}`} className="sweep flex max-w-xl items-center gap-4 rounded-[var(--radius-card)] border border-line bg-surface p-4 hover:border-line-2">
          <svg viewBox="0 0 16 16" className="size-5 shrink-0 text-cool" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinejoin="round" aria-hidden>
            <path d="M4.5 2.5h5l2.5 2.5v8.5h-7.5zM9.5 2.5V5H12M6.5 8.5h3M6.5 11h3" />
          </svg>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-sm text-muted">{kindWords(event.kind)}</span>
            <span className="font-medium text-ink">{event.title}</span>
          </span>
          <span className="text-sm text-ink-2">Open</span>
        </Link>
      );
    case "status":
      return (
        <div className="flex flex-col gap-1 pt-1">
          <p className="font-medium">{event.status === "running" || event.status === "queued" ? "Started" : STATUS_WORDS[event.status]}</p>
          {event.reason && <p className="max-w-[68ch] text-[0.9375rem] text-ink-2">{event.reason}</p>}
        </div>
      );
  }
}
