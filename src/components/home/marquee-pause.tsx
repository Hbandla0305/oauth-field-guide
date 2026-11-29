"use client";

import { useState } from "react";

// The marquee moves for longer than five seconds, so it gets a visible pause (WCAG 2.2.2).
// Toggles data-paused on the nearest [data-marquee]; the CSS does the rest.
export function MarqueePause() {
  const [paused, setPaused] = useState(false);
  return (
    <button
      type="button"
      aria-pressed={paused}
      onClick={(e) => {
        const root = e.currentTarget.closest<HTMLElement>("[data-marquee]");
        const next = !paused;
        if (root) {
          if (next) root.dataset.paused = "";
          else delete root.dataset.paused;
        }
        setPaused(next);
      }}
      className="inline-flex min-h-9 items-center gap-2 rounded-[var(--radius-pill)] px-2 font-medium text-ink-2 hover:bg-faint hover:text-ink motion-reduce:hidden"
    >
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
      {paused ? "Play" : "Pause"}
    </button>
  );
}
