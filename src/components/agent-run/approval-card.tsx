"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { RunView } from "@/lib/harness/types";
import { toolWords } from "./words";

type Pending = RunView["approvals"][number];
type Plain = string | number | boolean;
type Draft = { kind: "fields"; values: Record<string, Plain>; json: Record<string, string> } | { kind: "json"; text: string };

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const isPlain = (x: unknown): x is Plain => typeof x === "string" || typeof x === "number" || typeof x === "boolean";

function draftOf(input: unknown): Draft {
  if (!isRecord(input)) return { kind: "json", text: JSON.stringify(input ?? {}, null, 2) };
  const values: Record<string, Plain> = {};
  const json: Record<string, string> = {};
  for (const [k, v] of Object.entries(input)) {
    if (isPlain(v)) values[k] = v;
    else json[k] = JSON.stringify(v, null, 2);
  }
  return { kind: "fields", values, json };
}

// Back to an object, or the reason it can't be. Numbers stay numbers; JSON fields must parse.
function inputOf(draft: Draft, original: unknown): { ok: true; value: Record<string, unknown> } | { ok: false; error: string } {
  if (draft.kind === "json") {
    try {
      const v = JSON.parse(draft.text);
      return isRecord(v) ? { ok: true, value: v } : { ok: false, error: "The input must be a JSON object, in curly braces." };
    } catch {
      return { ok: false, error: "That isn't valid JSON. Check the quotes and commas." };
    }
  }
  const out: Record<string, unknown> = {};
  const orig = isRecord(original) ? original : {};
  for (const k of Object.keys(orig)) {
    if (k in draft.values) {
      const v = draft.values[k];
      if (typeof orig[k] === "number") {
        const n = Number(v);
        if (v === "" || !Number.isFinite(n)) return { ok: false, error: `${label(k)} must be a number.` };
        out[k] = n;
      } else out[k] = v;
    } else {
      try {
        out[k] = JSON.parse(draft.json[k]);
      } catch {
        return { ok: false, error: `${label(k)} isn't valid JSON. Check the quotes and commas.` };
      }
    }
  }
  return { ok: true, value: out };
}

function label(key: string): string {
  const s = key.replace(/_/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// The one amber thing on the run page: what the agent wants to do, and the person's three answers.
// Nothing here decides on its own; every button is a person's click.
export function ApprovalCard({ approval, onDecide }: { approval: Pending; onDecide: (decision: "approve" | "reject", input?: Record<string, unknown>) => Promise<string | null> }) {
  const { preview } = approval;
  const question = preview.kind === "question";
  const [mode, setMode] = useState<"view" | "edit" | "reject">("view");
  const [draft, setDraft] = useState<Draft>(() => draftOf(approval.input));
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const id = useId();

  // When a request appears, bring it into view and move focus to it.
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    heading.current?.closest("section")?.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [approval.id]);

  async function send(decision: "approve" | "reject", input?: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    const err = await onDecide(decision, input);
    if (err) {
      setError(err);
      setBusy(false);
    }
  }

  function approveEdited() {
    const r = inputOf(draft, approval.input);
    if (!r.ok) return setError(r.error);
    send("approve", r.value);
  }

  return (
    <section aria-labelledby={`${id}-title`} className="rounded-[var(--radius-card)] border-2 border-accent bg-surface">
      <div className="flex flex-col gap-1 border-b border-line bg-accent-soft px-5 py-3 sm:px-6">
        <p className="text-sm text-ink-2">{question ? "The agent has a question" : `Waiting for you: ${toolWords(approval.tool)}`}</p>
        <h2 id={`${id}-title`} ref={heading} tabIndex={-1} style={{ outline: "none" }} className="text-xl leading-snug">
          {preview.title}
        </h2>
      </div>

      <div className="flex flex-col gap-5 p-5 sm:p-6">
        <p className="max-w-[68ch] text-ink-2">{preview.summary}</p>

        {question ? (
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (answer.trim()) send("approve", { answer: answer.trim() });
            }}
          >
            <label htmlFor={`${id}-answer`} className="font-medium">
              Your answer
            </label>
            <textarea
              id={`${id}-answer`}
              value={answer}
              onChange={(e) => setAnswer(e.target.value.slice(0, 2000))}
              rows={3}
              maxLength={2000}
              className="w-full resize-y rounded-[var(--radius-pill)] border border-line-2 bg-surface px-3 py-2.5 text-[0.9375rem] focus:border-ink focus:outline-none"
            />
            {error && <p role="alert" className="text-bad">{error}</p>}
            <div className="flex flex-wrap gap-3">
              <button type="submit" disabled={busy || !answer.trim()} className="btn btn-primary">
                {busy ? "Sending" : "Send answer"}
              </button>
              <button type="button" disabled={busy} onClick={() => send("reject")} className="btn">
                Skip the question
              </button>
            </div>
          </form>
        ) : mode === "edit" ? (
          <div className="flex flex-col gap-4">
            <p className="text-sm text-muted">Change what it will use. Your version is checked again before anything runs.</p>
            {draft.kind === "json" ? (
              <JsonBox id={`${id}-json`} label="Input" value={draft.text} onChange={(text) => setDraft({ kind: "json", text })} />
            ) : (
              <>
                {Object.entries(draft.values).map(([k, v]) => (
                  <PlainField key={k} id={`${id}-${k}`} name={label(k)} value={v} onChange={(nv) => setDraft({ ...draft, values: { ...draft.values, [k]: nv } })} />
                ))}
                {Object.entries(draft.json).map(([k, v]) => (
                  <JsonBox key={k} id={`${id}-${k}`} label={label(k)} value={v} onChange={(text) => setDraft({ ...draft, json: { ...draft.json, [k]: text } })} />
                ))}
              </>
            )}
            {error && <p role="alert" className="text-bad">{error}</p>}
            <div className="flex flex-wrap gap-3">
              <button type="button" disabled={busy} onClick={approveEdited} className="btn btn-primary">
                {busy ? "Sending" : "Approve with my edits"}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setDraft(draftOf(approval.input));
                  setError(null);
                  setMode("view");
                }}
                className="btn"
              >
                Discard edits
              </button>
            </div>
          </div>
        ) : (
          <>
            {preview.fields.length > 0 && (
              <table className="w-full text-left text-[0.9375rem]">
                <caption className="sr-only">What will be used</caption>
                <tbody>
                  {preview.fields.map((f, i) => (
                    <tr key={`${f.label}-${i}`} className="border-t border-line first:border-t-0">
                      <th scope="row" className="w-[7.5rem] py-2.5 pr-4 align-top font-normal text-muted sm:w-[9rem]">
                        {f.label}
                      </th>
                      <td className="py-2.5 whitespace-pre-wrap text-ink">{f.value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {preview.destination && (
              <p className="text-[0.9375rem]">
                <span className="text-muted">Goes to </span>
                <span className="text-ink">{preview.destination}</span>
              </p>
            )}
            {error && <p role="alert" className="text-bad">{error}</p>}
            {mode === "reject" ? (
              <div className="flex flex-col gap-3 rounded-[var(--radius-pill)] border border-line bg-faint p-4">
                <p>Say no to this? The agent is told you declined, and nothing is sent or changed.</p>
                <div className="flex flex-wrap gap-3">
                  <button type="button" disabled={busy} onClick={() => send("reject")} className="btn">
                    {busy ? "Sending" : "Yes, say no"}
                  </button>
                  <button type="button" disabled={busy} onClick={() => setMode("view")} className="btn">
                    Back
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap gap-3">
                <button type="button" disabled={busy} onClick={() => send("approve")} className="btn btn-primary">
                  {busy ? "Sending" : "Approve"}
                </button>
                <button type="button" disabled={busy} onClick={() => setMode("edit")} className="btn">
                  Edit
                </button>
                <button type="button" disabled={busy} onClick={() => setMode("reject")} className="btn">
                  Reject
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}

function PlainField({ id, name, value, onChange }: { id: string; name: string; value: Plain; onChange: (v: Plain) => void }) {
  if (typeof value === "boolean")
    return (
      <label htmlFor={id} className="flex min-h-11 items-center gap-3">
        <input id={id} type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} className="size-4 accent-[var(--c-person)]" />
        {name}
      </label>
    );
  const long = typeof value === "string" && (value.length > 80 || value.includes("\n"));
  const cls = "w-full rounded-[var(--radius-pill)] border border-line-2 bg-surface px-3 py-2.5 text-[0.9375rem] focus:border-ink focus:outline-none";
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="font-medium">
        {name}
      </label>
      {long ? (
        <textarea id={id} value={String(value)} onChange={(e) => onChange(e.target.value)} rows={Math.min(10, String(value).split("\n").length + 1)} className={`${cls} resize-y`} />
      ) : (
        <input id={id} type={typeof value === "number" ? "number" : "text"} inputMode={typeof value === "number" ? "decimal" : undefined} value={String(value)} onChange={(e) => onChange(e.target.value)} className={`${cls} min-h-11`} />
      )}
    </div>
  );
}

function JsonBox({ id, label: name, value, onChange }: { id: string; label: string; value: string; onChange: (v: string) => void }) {
  let valid = true;
  try {
    JSON.parse(value);
  } catch {
    valid = false;
  }
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="font-medium">
        {name} <span className="font-normal text-muted">(JSON)</span>
      </label>
      <textarea
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={Math.min(10, value.split("\n").length + 1)}
        spellCheck={false}
        aria-invalid={!valid}
        aria-describedby={valid ? undefined : `${id}-err`}
        className={`measured w-full resize-y rounded-[var(--radius-pill)] border bg-surface px-3 py-2.5 text-sm focus:outline-none ${valid ? "border-line-2 focus:border-ink" : "border-bad"}`}
      />
      {!valid && (
        <p id={`${id}-err`} className="text-sm text-bad">
          Not valid JSON yet.
        </p>
      )}
    </div>
  );
}
