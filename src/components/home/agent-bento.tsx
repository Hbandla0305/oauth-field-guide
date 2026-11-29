"use client";

import { motion } from "motion/react";
import { createContext, useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Typewriter } from "@/components/typewriter";
import { Reading } from "@/components/ui/reading";
import { TextShimmer } from "@/components/ui/text-shimmer";
import { usePlayable } from "@/components/ui/use-playable";

export type BentoPrices = { question: number; draft: number; pack: number; research: number; signup: number };

// One pause for every demo in the section (they all move for longer than five seconds).
const Paused = createContext(false);

const credits = (n: number) => `${n} credit${n === 1 ? "" : "s"}`;

// Runs `tick` every `ms` while the tile is on screen, the tab is visible, nothing is paused and
// the pointer is not resting on the tile. Returns the ref for the tile and whether it has been seen.
function useLoop(tick: () => number | void, ms: number) {
  const ref = useRef<HTMLDivElement>(null);
  const paused = useContext(Paused);
  const [hover, setHover] = useState(false);
  const { play, seen, reduce } = usePlayable(ref, 0.4);
  const run = play && !paused && !hover;
  const tickRef = useRef(tick);
  tickRef.current = tick;

  useEffect(() => {
    if (!run) return;
    let timer: ReturnType<typeof setTimeout>;
    const go = () => {
      const extra = tickRef.current();
      timer = setTimeout(go, typeof extra === "number" ? extra : ms);
    };
    timer = setTimeout(go, ms);
    return () => clearTimeout(timer);
  }, [run, ms]);

  const bind = { ref, onPointerEnter: () => setHover(true), onPointerLeave: () => setHover(false) };
  return { bind, seen, reduce };
}

function Tile({ title, body, tag, footer, className, i, children, bind }: { title: string; body: string; tag?: string; footer?: ReactNode; className?: string; i: number; children: ReactNode; bind: ReturnType<typeof useLoop>["bind"] }) {
  return (
    <div {...bind} data-reveal-item style={{ "--i": i } as CSSProperties} className={`flex flex-col gap-6 p-6 sm:p-7 ${className ?? ""}`}>
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-xl leading-tight">{title}</h3>
          {tag && <span className="rounded-[4px] border border-line px-1.5 py-0.5 text-xs font-medium text-muted">{tag}</span>}
        </div>
        <p className="max-w-[52ch] text-[0.9375rem] text-muted">{body}</p>
      </div>
      <div className="flex flex-1 flex-col justify-center">{children}</div>
      {footer && <p className="text-sm text-muted">{footer}</p>}
    </div>
  );
}

// A demo that walks 0..total, one step every `ms`, then rests on the finished state for `rest`.
// Starts finished, which is also what no-JS and reduced motion show.
function useSteps(total: number, ms: number, rest: number) {
  const at = useRef(total);
  const [k, setK] = useState(total);
  const loop = useLoop(() => {
    at.current = at.current >= total ? 0 : at.current + 1;
    setK(at.current);
    return at.current === total ? rest : undefined;
  }, ms);
  return { ...loop, k };
}

// (a) A privacy-policy section writing itself.
const POLICY =
  "Google user data. Acme AI reads the sender, subject and body of the messages you choose to summarise, only to write that summary. We never use Gmail data to train models, never sell it, and delete it 30 days after you disconnect.";

function PolicyTile({ prices }: { prices: BentoPrices }) {
  const [pass, setPass] = useState(0);
  // Roughly how long one pass takes to type (speed 26ms, longer beats after punctuation), plus a rest.
  const typing = POLICY.length * 26 + (POLICY.match(/[?,.]/g)?.length ?? 0) * 26 * 4;
  const { bind, seen, reduce } = useLoop(() => setPass((n) => n + 1), typing + 3800);
  return (
    <Tile
      i={0}
      bind={bind}
      className="lg:col-span-7"
      title="Drafts the paperwork reviewers read"
      body="Scope justifications, the privacy policy section, a demo script and reviewer notes, written from the guide and your app's details."
      footer={`In the review pack: ${credits(prices.pack)}. One document: ${credits(prices.draft)}.`}
    >
      <div className="rounded-[var(--radius-pill)] border border-line bg-paper p-5">
        <p className="text-sm text-muted">privacy-policy.md, section 4</p>
        <p className="mt-2 text-[0.9375rem] leading-relaxed text-ink-2">{seen && !reduce ? <Typewriter key={pass} text={POLICY} speed={26} startDelay={300} /> : POLICY}</p>
      </div>
    </Tile>
  );
}

// (b) Redirect URIs checked one by one against what the console has registered.
const URIS: [uri: string, ok: boolean][] = [
  ["https://acme.ai/oauth/callback", true],
  ["http://localhost:3000/oauth/callback", true],
  ["https://staging.acme.ai/oauth/callback", false],
];

function RedirectTile() {
  // 0..URIS.length checked; the row at `k` is being checked.
  const { bind, seen, k } = useSteps(URIS.length, 950, 3200);
  // Before the tile is seen, show the finished check (also what no-JS and reduced motion get).
  const done = seen ? k : URIS.length;
  return (
    <Tile i={1} bind={bind} className="lg:col-span-5" tag="Coming soon" title="Checks your redirect URIs" body="Compares the callback URLs your app sends with the ones registered in the provider's console, before a user hits the error.">
      <ul className="flex flex-col rounded-[var(--radius-pill)] border border-line">
        {URIS.map(([uri, ok], i) => {
          const state = i < done ? (ok ? "ok" : "bad") : i === done ? "checking" : "waiting";
          return (
            <li key={uri} className={`flex min-h-12 items-center justify-between gap-3 px-4 py-2 ${i ? "border-t border-line" : ""}`}>
              <span className="measured min-w-0 truncate text-sm text-ink-2">{uri}</span>
              <span className="w-[7.5rem] shrink-0 text-right text-sm font-medium">
                {state === "ok" && <motion.span initial={seen ? { opacity: 0, y: 4 } : false} animate={{ opacity: 1, y: 0 }} className="inline-block rounded-[4px] bg-ok-soft px-1.5 py-0.5 text-ok">✓ Registered</motion.span>}
                {state === "bad" && <motion.span initial={seen ? { opacity: 0, y: 4 } : false} animate={{ opacity: 1, y: 0 }} className="inline-block rounded-[4px] bg-bad-soft px-1.5 py-0.5 text-bad">✗ Missing</motion.span>}
                {state === "checking" && <TextShimmer>Checking</TextShimmer>}
                {state === "waiting" && <span className="text-muted">Waiting</span>}
              </span>
            </li>
          );
        })}
      </ul>
    </Tile>
  );
}

// (c) The live research run, stage by stage, as the agent's pipeline does it.
const STAGES = ["Identify the app", "Probe its OAuth metadata, logged out", "Read the official docs", "Try the first setup steps", "Dig into open questions", "Audit every claim against its sources"];

function TrailTile({ prices }: { prices: BentoPrices }) {
  const { bind, seen, k } = useSteps(STAGES.length, 1050, 3000);
  const done = seen ? k : STAGES.length;
  return (
    <Tile
      i={2}
      bind={bind}
      className="lg:col-span-5"
      title="Researches a provider it has never seen"
      body="Ask for any app that is not in the library. The agent reads the provider's own docs and shows its trail."
      footer={`About two minutes, ${credits(prices.research)}.`}
    >
      <ol className="relative flex flex-col gap-3 border-l border-line pl-5">
        {STAGES.map((s, i) => {
          const state = i < done ? "done" : i === done ? "active" : "waiting";
          return (
            <li key={s} className="relative flex min-h-6 items-center text-[0.9375rem]">
              <span
                aria-hidden
                className={`absolute -left-[1.6rem] grid size-3 place-items-center rounded-full border transition-colors duration-300 ${state === "done" ? "border-cool bg-cool" : state === "active" ? "border-cool bg-surface" : "border-line-2 bg-surface"}`}
              />
              {state === "active" ? <TextShimmer>{s}</TextShimmer> : <span className={state === "done" ? "text-ink-2" : "text-muted"}>{s}</span>}
            </li>
          );
        })}
      </ol>
    </Tile>
  );
}

// (d) What an action costs: credits, or nothing on your own key. Flips on its own until touched.
function CostTile({ prices }: { prices: BentoPrices }) {
  const [own, setOwn] = useState(false);
  const [auto, setAuto] = useState(true);
  const { bind } = useLoop(() => {
    if (auto) setOwn((o) => !o);
  }, 3000);
  const rows: [string, number][] = [
    ["Ask a question about a guide", prices.question],
    ["Draft one document", prices.draft],
    ["Build the full review pack", prices.pack],
    ["Research a new provider", prices.research],
  ];
  const pick = (v: boolean) => {
    setAuto(false);
    setOwn(v);
  };
  return (
    <Tile
      i={3}
      bind={bind}
      className="lg:col-span-7"
      title="Runs on credits, or on your own key"
      body={`Sign in for ${prices.signup} free credits. Add an OpenAI, Claude or Groq key and every action runs on it, free here.`}
    >
      <div className="grid gap-6 sm:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] sm:items-center">
        <div className="flex flex-col gap-3">
          <div role="radiogroup" aria-label="How you pay" className="inline-flex self-start rounded-[var(--radius-pill)] border border-line p-1">
            {(
              [
                [false, "Credits"],
                [true, "Your key"],
              ] as const
            ).map(([v, label]) => (
              <button key={label} type="button" role="radio" aria-checked={own === v} onClick={() => pick(v)} className={`relative min-h-9 rounded-[4px] px-3 text-sm font-medium transition-colors ${own === v ? "text-ink" : "text-muted hover:text-ink"}`}>
                {own === v && <motion.span layoutId="bento-pay" className="absolute inset-0 rounded-[4px] bg-accent-soft" transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }} />}
                <span className="relative">{label}</span>
              </button>
            ))}
          </div>
          <p className="text-sm text-muted">A privacy policy draft costs</p>
          <Reading value={own ? "Your key: free" : credits(prices.draft)} live={!auto} className="measured text-[clamp(1.75rem,2.6vw,2.25rem)] leading-none tracking-[-0.03em]" />
        </div>
        <ul className="flex flex-col text-[0.9375rem]">
          {rows.map(([what, n], i) => (
            <li key={what} className={`sweep flex min-h-11 items-center justify-between gap-3 px-1 ${i ? "border-t border-line" : ""}`}>
              <span className="text-ink-2">{what}</span>
              <Reading value={own ? "free" : credits(n)} live={false} className={`measured text-sm ${own ? "text-ok" : "text-person"}`} />
            </li>
          ))}
        </ul>
      </div>
    </Tile>
  );
}

// What the agent does, as four small demos on one surface. Each plays when it scrolls into view,
// rests while hovered, and the section has one pause for all of them.
export function AgentBento({ prices }: { prices: BentoPrices }) {
  const [paused, setPaused] = useState(false);
  return (
    <Paused.Provider value={paused}>
      <div className="flex flex-col gap-3">
        <div className="flex justify-end">
          <button type="button" aria-pressed={paused} onClick={() => setPaused((p) => !p)} className="inline-flex min-h-9 items-center gap-2 rounded-[var(--radius-pill)] px-2 text-sm font-medium text-ink-2 hover:bg-faint hover:text-ink motion-reduce:hidden">
            <svg viewBox="0 0 12 12" className="size-3" aria-hidden>
              {paused ? (
                <path d="M3 2l7 4-7 4z" fill="currentColor" />
              ) : (
                <>
                  <rect x="2.5" y="2" width="2.2" height="8" rx="0.6" fill="currentColor" />
                  <rect x="7.3" y="2" width="2.2" height="8" rx="0.6" fill="currentColor" />
                </>
              )}
            </svg>
            {paused ? "Play the demos" : "Pause the demos"}
          </button>
        </div>
        <div className="panels lg:grid-cols-12">
          <PolicyTile prices={prices} />
          <RedirectTile />
          <TrailTile prices={prices} />
          <CostTile prices={prices} />
        </div>
      </div>
    </Paused.Provider>
  );
}
