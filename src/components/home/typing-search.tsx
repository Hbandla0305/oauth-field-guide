"use client";

import { useEffect, useRef, useState } from "react";
import { openPalette } from "@/components/ui/command-palette";
import { usePlayable } from "@/components/ui/use-playable";

const QUERIES = ["gmail.send review time", "Slack marketplace review", "HubSpot install limit", "Atlassian OAuth 2.0 3LO"];

const TYPE_MS = 55;
const DELETE_MS = 28;
const HOLD_MS = 1800;
const GAP_MS = 380;

// Looks like a search field and opens the command palette. Its placeholder types and deletes real
// example queries; it holds still on hover or focus, off screen, and with reduced motion.
export function TypingSearch({ label }: { label: string }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [text, setText] = useState(QUERIES[0]);
  const [hold, setHold] = useState(false);
  const { play } = usePlayable(ref, 0.5);
  // Where the loop is, kept outside state so pausing and resuming carry on from the same letter.
  const at = useRef({ q: 0, n: QUERIES[0].length, deleting: true, held: true });

  useEffect(() => {
    if (!play || hold) return;
    let timer: ReturnType<typeof setTimeout>;
    const step = () => {
      const s = at.current;
      const q = QUERIES[s.q];
      let wait = s.deleting ? DELETE_MS : TYPE_MS;
      if (s.held) {
        s.held = false;
        wait = HOLD_MS;
      } else if (s.deleting) {
        s.n -= 1;
        if (s.n <= 0) {
          s.deleting = false;
          s.q = (s.q + 1) % QUERIES.length;
          wait = GAP_MS;
        }
      } else {
        s.n += 1;
        if (s.n >= q.length) {
          s.deleting = true;
          s.held = true;
        }
      }
      setText(QUERIES[s.q].slice(0, Math.max(0, s.n)));
      timer = setTimeout(step, wait);
    };
    timer = setTimeout(step, TYPE_MS);
    return () => clearTimeout(timer);
  }, [play, hold]);

  return (
    <button
      ref={ref}
      type="button"
      onClick={openPalette}
      onPointerEnter={() => setHold(true)}
      onPointerLeave={() => setHold(false)}
      onFocus={() => setHold(true)}
      onBlur={() => setHold(false)}
      aria-label={label}
      className="group flex min-h-12 w-full max-w-[440px] items-center gap-3 rounded-[var(--radius-pill)] border border-line bg-surface px-4 text-left text-[0.9375rem] text-muted transition-colors hover:border-line-2 hover:text-ink"
    >
      <svg viewBox="0 0 16 16" className="size-4 shrink-0" aria-hidden>
        <circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <path d="M10.5 10.5L14 14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
      <span aria-hidden className="flex min-w-0 flex-1 items-center overflow-hidden whitespace-nowrap">
        <span className="truncate">{text}</span>
        <span className="ml-px inline-block h-[1.1em] w-px shrink-0 bg-person motion-safe:animate-[blink_1s_steps(1)_infinite]" />
      </span>
      <span aria-hidden className="shrink-0 rounded-[4px] border border-line px-1.5 py-0.5 text-xs text-muted group-hover:border-line-2">
        Search
      </span>
    </button>
  );
}
