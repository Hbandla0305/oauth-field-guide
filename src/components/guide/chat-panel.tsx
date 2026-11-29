"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import type { Guide } from "@/lib/guide-schema";
import { EMPTY_PROFILE, defaultConfig, setupUrl, supportsSetup, type Profile } from "@/lib/setup-links";
import { safeHref } from "@/lib/request-guard";
import { CopyButton } from "../ui/copy-button";
import { TextShimmer } from "../ui/text-shimmer";

// `label` is what the user sees in their bubble; `content` is what the AI receives. `marks` are
// where each streamed chunk began, so the newest chunks can fade in.
type Message = { role: "user" | "assistant"; content: string; task?: "draft" | "pack"; label?: string; marks?: number[] };

// What the assistant is busy producing, so the button that asked for it can show "Drafting…".
export type Working = { kind: "draft"; title: string } | { kind: "pack" };

// How many of the latest chunks are still fading in.
const FRESH_CHUNKS = 6;

// What the panel was opened to do: a question, a draft for one step, the review pack, or app setup.
export type AssistantTask = { kind: "draft"; title: string; detail?: string } | { kind: "pack" } | { kind: "setup" };

// Credit prices, passed from the server page only when accounts are switched on (null otherwise,
// and then nothing about credits shows).
export type CreditCosts = { question: number; draft: number; pack: number };

// From GET /api/credits: when the user's own key is in use, actions cost nothing and we say whose key runs.
type ByokState = { active: boolean; provider: "openai" | "groq" | null; providers?: ("openai" | "groq")[] };
const KEY_NAMES = { openai: "OpenAI", groq: "Groq" } as const;
function byokLabel(b: ByokState | null): string | null {
  if (!b?.active || !b.provider) return null;
  const names = (b.providers?.length ? b.providers : [b.provider]).map((p) => KEY_NAMES[p]);
  return `Using your ${names.join(" and ")} ${names.length > 1 ? "keys" : "key"}`;
}

// Why the last request was turned away before any AI ran: not signed in, or out of credits.
type Gate = { kind: "signin" } | { kind: "credits"; message: string };

const credits = (n: number) => `${n} credit${n === 1 ? "" : "s"}`;

const MAX_MESSAGES = 8;
const PROFILE_KEY = "oauth-guide:profile";

function questions(g: Guide): string[] {
  const out = ["What's the fastest way to get any user connected?"];
  if (g.scopeTiers.some((t) => t.reviewRequired)) out.unshift("What triggers review, and how do I avoid it?");
  if (g.blockers[0]) out.push(`How do I fix “${g.blockers[0].symptom.slice(0, 60)}${g.blockers[0].symptom.length > 60 ? "…" : ""}”?`);
  return out.slice(0, 3);
}

function useProfile(): [Profile, (p: Profile) => void] {
  const [profile, setProfile] = useState<Profile>(EMPTY_PROFILE);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(PROFILE_KEY) ?? "null");
      if (saved && typeof saved === "object") setProfile({ ...EMPTY_PROFILE, ...saved });
    } catch {
      // storage unavailable: keep empty
    }
  }, []);
  return [
    profile,
    (p) => {
      setProfile(p);
      try {
        localStorage.setItem(PROFILE_KEY, JSON.stringify(p));
      } catch {}
    },
  ];
}

export function ChatPanel({
  open,
  onClose,
  guide,
  task,
  onTaskStarted,
  onWorking,
  costs = null,
}: {
  open: boolean;
  onClose: () => void;
  guide: Guide;
  task: AssistantTask | null;
  onTaskStarted: () => void;
  onWorking?: (w: Working | null) => void;
  costs?: CreditCosts | null;
}) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [gate, setGate] = useState<Gate | null>(null);
  const [view, setView] = useState<"main" | "setup">("main");
  const [profile, setProfile] = useProfile();
  const [byok, setByok] = useState<ByokState | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  // Block body on purpose: newer browsers return a Promise from scrollIntoView, and an effect
  // that returns anything but a cleanup function crashes React.
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages]);

  // Whether the user's own key is in use (then no credit costs show). Only asked when accounts are on.
  useEffect(() => {
    if (!open || !costs) return;
    let live = true;
    fetch("/api/credits", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => live && setByok(d?.byok ?? null))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [open, costs]);
  const keyInUse = byokLabel(byok);
  const shown = keyInUse ? null : costs;

  const full = messages.length >= MAX_MESSAGES;

  // Elapsed seconds while a task runs, so a 30–40 second draft doesn't look stalled.
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (!busy) return;
    setElapsed(0);
    const t0 = Date.now();
    const id = setInterval(() => setElapsed(Math.round((Date.now() - t0) / 1000)), 1000);
    return () => clearInterval(id);
  }, [busy]);

  async function send(content: string, kind?: "draft" | "pack", label?: string, title?: string) {
    const text = content.trim();
    if (!text || busy || full) return;
    setError(null);
    setGate(null);
    setInput("");
    setView("main");
    const history: Message[] = [...messages, { role: "user", content: text, task: kind, label }];
    setMessages([...history, { role: "assistant", content: "", task: kind }]);
    setBusy(true);
    if (kind) onWorking?.(kind === "pack" ? { kind } : { kind, title: title ?? "" });
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ slug: guide.app.slug, messages: history.map(({ role, content }) => ({ role, content })), task: kind ?? null, profile }),
      });
      if (!res.ok || !res.body) {
        const body = await res.json().catch(() => ({}));
        setMessages(history.slice(0, -1));
        if (!kind) setInput(text);
        if (res.status === 401) setGate({ kind: "signin" });
        else if (res.status === 402) setGate({ kind: "credits", message: body.error ?? "You're out of credits." });
        else setError(body.error ?? "That request couldn't be completed. Try again.");
        return;
      }
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let out = "";
      const marks: number[] = [];
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        marks.push(out.length);
        out += value;
        setMessages([...history, { role: "assistant", content: out, task: kind, marks: marks.slice(-FRESH_CHUNKS) }]);
      }
      // Settled: drop the marks so the finished answer renders as plain text.
      setMessages([...history, { role: "assistant", content: out, task: kind }]);
    } catch {
      setError("The connection dropped. Try again.");
    } finally {
      setBusy(false);
      if (kind) onWorking?.(null);
    }
  }

  const draft = (title: string, detail?: string) =>
    send(`Do this for me: ${title}.${detail ? ` Context from the guide: ${detail.slice(0, 300)}` : ""}`.slice(0, 480), "draft", `Do it with AI: ${title}`, title);
  const pack = () => send(`Build my review pack for ${guide.app.name}.`, "pack", "Build my review pack");

  // Start whatever the panel was opened for (e.g. "Do it with AI" on a step).
  useEffect(() => {
    if (!open || !task) return;
    onTaskStarted();
    if (task.kind === "setup") setView("setup");
    else if (task.kind === "pack") pack();
    else draft(task.title, task.detail);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, task]);

  const actions = guide.agentCanDo.slice(0, 5);

  // Slides in from the right on a spring (the page's MotionConfig turns the slide off under
  // reduced motion, leaving an instant panel); the backdrop fades.
  return (
    <AnimatePresence>
      {open && (
    <motion.div key="chat" className="fixed inset-0 z-50 flex justify-end">
      <motion.button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="absolute inset-0 bg-ink/20"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.22, ease: "easeOut" }}
      />
      <motion.aside
        role="dialog"
        aria-modal="true"
        aria-label={`Chat about ${guide.app.name}`}
        className="relative flex h-full w-full flex-col bg-surface shadow-2xl sm:w-[30rem]"
        initial={{ x: "100%" }}
        animate={{ x: 0 }}
        exit={{ x: "100%", transition: { type: "spring", stiffness: 520, damping: 50 } }}
        transition={{ type: "spring", stiffness: 340, damping: 34, mass: 0.9 }}
      >
        <header className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
          <div>
            <h2 className="font-display text-lg font-semibold">Chat about this guide</h2>
            <p className="text-sm text-muted">Ask questions, or have the AI do the work for you.</p>
            {keyInUse && <p className="mt-1 text-sm text-cool">{keyInUse}</p>}
          </div>
          <button type="button" onClick={onClose} className="rounded-md px-2 py-1 text-muted hover:bg-faint hover:text-ink" aria-label="Close">
            ✕
          </button>
        </header>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5" aria-live="polite">
          {view === "setup" && supportsSetup(guide.app.slug) ? (
            <SetupView slug={guide.app.slug} appName={guide.app.name} profile={profile} onBack={() => setView("main")} />
          ) : (
            <>
              <ProfileForm profile={profile} onChange={setProfile} />

              {messages.length === 0 && (
                <>
                  <section>
                    <h3 className="text-sm font-medium">Have the AI do it</h3>
                    <ul className="mt-2 space-y-2">
                      {supportsSetup(guide.app.slug) && (
                        <Action title={`Create the ${guide.app.name} app for me`} hint="Builds the app's configuration and opens the console pre-filled. You review and press Create." onClick={() => setView("setup")} />
                      )}
                      <Action title="Build my review pack" hint="Scope justifications, privacy policy section, demo script and reviewer instructions, ready to download." cost={shown?.pack} onClick={pack} />
                      {actions.map((a) => (
                        <Action key={a} title={a} cost={shown?.draft} onClick={() => draft(a)} />
                      ))}
                    </ul>
                  </section>
                  <section>
                    <h3 className="text-sm font-medium">
                      Or ask a question{shown && <span className="ml-1.5 font-normal text-muted">{credits(shown.question)} each</span>}
                    </h3>
                    <ul className="mt-2 space-y-2">
                      {questions(guide).map((q) => (
                        <li key={q}>
                          <button type="button" onClick={() => send(q)} className="block w-full rounded-lg border border-line px-3 py-2 text-left text-sm hover:border-ink">
                            {q}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                </>
              )}

              {messages.map((m, i) =>
                m.role === "user" ? (
                  <div key={i} className="ml-8 rounded-lg bg-ink px-3.5 py-2.5 text-sm text-surface">
                    {m.task && <span className="mr-1.5 text-trivial-bg">▶</span>}
                    {m.label ?? m.content}
                  </div>
                ) : (
                  <div key={i}>
                    <div className="text-sm leading-relaxed [overflow-wrap:anywhere] text-ink">
                      {m.content ? (
                        <Formatted text={m.content} sources={guide.sources} marks={m.marks} />
                      ) : busy && i === messages.length - 1 ? (
                        <TextShimmer>{m.task ? `Drafting… this usually takes 30–40 seconds · ${elapsed}s` : "Reading the guide…"}</TextShimmer>
                      ) : null}
                    </div>
                    {m.task && m.content && !(busy && i === messages.length - 1) && <ResultActions text={m.content} filename={`${guide.app.slug}-${m.task === "pack" ? "review-pack" : "draft"}.md`} />}
                  </div>
                ),
              )}
              {error && (
                <p role="alert" className="rounded-lg bg-hard-bg px-3 py-2 text-sm text-hard">
                  {error}
                </p>
              )}
              {gate && <GateNotice gate={gate} />}
              {full && <p className="text-sm text-muted">This conversation has reached its limit. Close and reopen the panel to start a new one.</p>}
              {messages.length > 0 && !busy && !full && (
                <button type="button" onClick={() => setMessages([])} className="text-sm text-muted underline underline-offset-2 hover:text-ink">
                  Start over and see all actions
                </button>
              )}
              <div ref={endRef} />
            </>
          )}
        </div>

        <form
          className="border-t border-line p-4"
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
        >
          <label htmlFor="chat-q" className="sr-only">
            Your question or task
          </label>
          <textarea
            id="chat-q"
            ref={inputRef}
            rows={2}
            maxLength={500}
            value={input}
            disabled={full}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send(input);
              }
            }}
            placeholder="Ask a question, or tell the AI what to draft"
            className="w-full resize-none rounded-lg border border-line px-3 py-2 text-sm focus:border-ink focus:outline-none disabled:bg-faint"
          />
          <div className="mt-2 flex items-center justify-between text-xs text-muted">
            <span>Answers use only this guide. Sources match the Resources tab.</span>
            <button type="submit" disabled={busy || full || !input.trim()} className="rounded-md bg-ink px-3 py-1.5 text-sm font-medium text-surface disabled:opacity-40">
              {busy ? "Working…" : "Send"}
            </button>
          </div>
        </form>
      </motion.aside>
    </motion.div>
      )}
    </AnimatePresence>
  );
}

// Answers are plain text with "-" or "1." lists. Lists render as real lists; everything else keeps
// its line breaks. No HTML is ever interpreted.
// While an answer streams, `marks` holds where its latest chunks began; text from those points
// renders in spans that fade in once (keyed by their start, so each chunk animates only when it
// first appears).
function Formatted({ text, sources, marks }: { text: string; sources: Guide["sources"]; marks?: number[] }) {
  const blocks: { list: "ul" | "ol" | null; lines: { body: string; at: number }[] }[] = [];
  let at = 0;
  for (const line of text.split("\n")) {
    const kind = /^\s*[-*•]\s+/.test(line) ? "ul" : /^\s*\d{1,2}[.)]\s+/.test(line) ? "ol" : null;
    const prefix = kind ? (line.match(/^\s*([-*•]|\d{1,2}[.)])\s+/)?.[0].length ?? 0) : 0;
    const body = line.slice(prefix);
    const last = blocks.at(-1);
    if (last && last.list === kind && (kind || body.trim())) last.lines.push({ body, at: at + prefix });
    else blocks.push({ list: kind, lines: [{ body, at: at + prefix }] });
    at += line.length + 1;
  }
  return (
    <div className="space-y-2">
      {blocks.map((b, i) =>
        b.list ? (
          <b.list key={i} className={`space-y-1 pl-5 ${b.list === "ul" ? "list-disc" : "list-decimal"} marker:text-muted`}>
            {b.lines.map((l, j) => (
              <li key={j}>
                <WithCitations text={l.body} at={l.at} marks={marks} sources={sources} />
              </li>
            ))}
          </b.list>
        ) : b.lines.map((l) => l.body).join("").trim() ? (
          <p key={i} className="whitespace-pre-wrap">
            <WithCitations text={b.lines.map((l) => l.body).join("\n")} at={b.lines[0].at} marks={marks} sources={sources} />
          </p>
        ) : null,
      )}
    </div>
  );
}

// Splits `text` (which starts at offset `at` in the whole answer) at the chunk marks; pieces from
// the latest chunks get the fade.
function Chunks({ text, at, marks }: { text: string; at: number; marks?: number[] }): ReactNode {
  if (!marks?.length) return text;
  const end = at + text.length;
  const bounds = [at, ...marks.filter((m) => m > at && m < end), end];
  return bounds.slice(0, -1).map((start, k) => {
    const piece = text.slice(start - at, bounds[k + 1] - at);
    return start >= marks[0] ? (
      <span key={start} className="og-chunk">
        {piece}
      </span>
    ) : (
      <Fragment key={start}>{piece}</Fragment>
    );
  });
}

// Turns "[3]" citations into links to the source. The title and site show as a native tooltip,
// which can't be clipped by the scrolling chat panel.
function WithCitations({ text, sources, at = 0, marks }: { text: string; sources: Guide["sources"]; at?: number; marks?: number[] }) {
  const parts = text.split(/(\[\d{1,2}\])/g);
  let offset = at;
  return (
    <>
      {parts.map((part, i) => {
        const start = offset;
        offset += part.length;
        const m = part.match(/^\[(\d{1,2})\]$/);
        const src = m ? sources[Number(m[1]) - 1] : undefined;
        const href = src ? safeHref(src.url) : undefined;
        if (!src || !href)
          return (
            <span key={i}>
              <Chunks text={part} at={start} marks={marks} />
            </span>
          );
        const host = new URL(href).hostname.replace(/^www\./, "");
        return (
          <a key={i} href={href} target="_blank" rel="noreferrer" title={`${src.title} (${host})`} aria-label={`Source ${m![1]}: ${src.title}`} className="text-cobalt underline decoration-cobalt/30 underline-offset-2 hover:decoration-cobalt">
            [{m![1]}]
          </a>
        );
      })}
    </>
  );
}

// Turned away before any AI ran. Amber: the next move is the person's (sign in, or wait for keys).
function GateNotice({ gate }: { gate: Gate }) {
  const [next, setNext] = useState("/");
  useEffect(() => setNext(`${window.location.pathname}${window.location.search}`), []);
  return (
    <div role="alert" className="rounded-lg border border-person/30 bg-accent-soft px-3.5 py-3 text-sm">
      {gate.kind === "signin" ? (
        <>
          <p className="font-medium">Sign in to use the assistant</p>
          <p className="mt-0.5 text-muted">Guides stay free to read. The AI needs an account, and new accounts start with free credits.</p>
          <Link href={`/signin?next=${encodeURIComponent(next)}`} className="btn btn-primary mt-3 min-h-9 px-4 text-sm">
            Sign in
          </Link>
        </>
      ) : (
        <>
          <p className="font-medium">You&rsquo;re out of credits</p>
          <p className="mt-0.5 text-muted">{gate.message.replace(/^You're out of credits\.\s*/, "")}</p>
          <p className="mt-1.5 text-muted">
            Or add your own OpenAI, Claude or Groq key on your{" "}
            <Link href="/account" className="underline decoration-line-2 underline-offset-2 hover:text-ink">
              account page
            </Link>{" "}
            and every action costs 0 credits.
          </p>
        </>
      )}
    </div>
  );
}

function Action({ title, hint, cost, onClick }: { title: string; hint?: string; cost?: number; onClick: () => void }) {
  return (
    <li>
      <button type="button" onClick={onClick} className="group flex w-full items-start gap-3 rounded-lg border border-trivial/30 bg-trivial-bg/40 px-3 py-2.5 text-left hover:border-trivial">
        <span aria-hidden className="mt-0.5 text-trivial">
          ▶
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium">{title}</span>
          {hint && <span className="mt-0.5 block text-xs text-muted">{hint}</span>}
        </span>
        {cost != null && <span className="mt-0.5 shrink-0 font-mono text-xs text-person">for {credits(cost)}</span>}
      </button>
    </li>
  );
}

function ResultActions({ text, filename }: { text: string; filename: string }) {
  const btn = "!min-h-7 !gap-1.5 !rounded-md !border-line !px-2 !text-xs hover:!border-ink";
  return (
    <div className="mt-2 flex gap-2">
      <CopyButton text={text} className={btn} />
      <button
        type="button"
        className={`btn ${btn}`}
        onClick={() => {
          const url = URL.createObjectURL(new Blob([text], { type: "text/markdown" }));
          Object.assign(document.createElement("a"), { href: url, download: filename }).click();
          URL.revokeObjectURL(url);
        }}
      >
        Download .md
      </button>
    </div>
  );
}

function ProfileForm({ profile, onChange }: { profile: Profile; onChange: (p: Profile) => void }) {
  const filled = Object.values(profile).filter((v) => v.trim()).length;
  const field = (key: keyof Profile, label: string, placeholder: string) => (
    <label className="block text-xs">
      <span className="text-muted">{label}</span>
      <input
        value={profile[key]}
        maxLength={key === "whatItDoes" ? 400 : 200}
        onChange={(e) => onChange({ ...profile, [key]: e.target.value })}
        placeholder={placeholder}
        className="mt-1 w-full rounded-md border border-line bg-surface px-2.5 py-1.5 text-sm focus:border-ink focus:outline-none"
      />
    </label>
  );
  return (
    <details className="rounded-lg border border-line bg-paper" open={filled === 0 ? undefined : false}>
      <summary className="cursor-pointer px-3 py-2 text-sm">
        <span className="font-medium">About your product</span>{" "}
        <span className="text-muted">{filled ? `${filled} of 4 filled, used in every draft` : "optional, makes drafts specific to you"}</span>
      </summary>
      <div className="space-y-2.5 px-3 pb-3">
        {field("productName", "Product name", "Acme Assistant")}
        {field("website", "Website", "https://acme.ai")}
        {field("redirectUrl", "OAuth redirect URL", "https://acme.ai/oauth/callback")}
        {field("whatItDoes", "What your agent does", "Summarises customer emails and drafts replies")}
        <p className="text-xs text-muted">Saved in this browser only.</p>
      </div>
    </details>
  );
}

// Builds the provider's app configuration and opens its console pre-filled. The user reviews
// everything there and presses Create; we never handle their credentials.
function SetupView({ slug, appName, profile, onBack }: { slug: "slack" | "github"; appName: string; profile: Profile; onBack: () => void }) {
  const [config, setConfig] = useState(() => defaultConfig(slug, profile));
  const result = setupUrl(slug, config);
  const steps =
    slug === "slack"
      ? ["Slack opens “Create an app” with this manifest. Pick your workspace.", "Review the scopes and redirect URL, then press Create.", "Under Install App, install it to your workspace to get the bot token."]
      : ["GitHub opens “Register new GitHub App” with these fields filled.", "Review the permissions and callback URL, then press Create GitHub App.", "On the app page, generate a client secret and store it in your backend."];
  return (
    <div className="space-y-4">
      <button type="button" onClick={onBack} className="text-sm text-muted hover:text-ink">
        ← Back
      </button>
      <div>
        <h3 className="font-medium">Create the {appName} app for you</h3>
        <p className="mt-1 text-sm text-muted">
          The agent filled in this configuration from your product details and the guide&rsquo;s advice (least-privilege permissions first). Edit anything, then open {appName}.
        </p>
      </div>
      <label className="block">
        <span className="sr-only">App configuration</span>
        <textarea value={config} onChange={(e) => setConfig(e.target.value)} rows={14} spellCheck={false} className="w-full rounded-lg border border-line bg-paper px-3 py-2 font-mono text-xs focus:border-ink focus:outline-none" />
      </label>
      {"error" in result ? (
        <p className="text-sm text-hard">{result.error}</p>
      ) : (
        <a href={result.url} target="_blank" rel="noreferrer" className="block rounded-lg bg-ink px-4 py-2.5 text-center font-medium text-surface hover:bg-ink/90">
          Open {appName} with this pre-filled
        </a>
      )}
      <div className="flex justify-between text-xs">
        <button type="button" onClick={() => setConfig(defaultConfig(slug, profile))} className="text-muted underline underline-offset-2 hover:text-ink">
          Reset to the suggested configuration
        </button>
      </div>
      <ol className="list-decimal space-y-1 pl-5 text-sm text-ink/80">
        {steps.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
      <p className="rounded-lg bg-faint px-3 py-2 text-xs text-muted">You stay in control: nothing is created until you press Create in {appName}. We never see your login or the app&rsquo;s secrets.</p>
    </div>
  );
}
