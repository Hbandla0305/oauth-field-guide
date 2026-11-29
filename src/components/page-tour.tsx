"use client";

import { useCallback, useEffect, useRef, useState } from "react";

// A short guided tour of a page, opened from "Show tips" in the footer.
export type TourIcon = "clock" | "search" | "agent" | "verdict" | "check" | "play" | "chat" | "compass" | "plug" | "clip";
export type TourStep = { icon: TourIcon; title: string; body: string };

// One 16px line icon per step, drawn in currentColor (the same approach as the agent-block glyphs).
const ICONS: Record<TourIcon, React.ReactNode> = {
  clock: (
    <>
      <circle cx="8" cy="8" r="6.25" />
      <path d="M8 4.5V8l2.5 1.75" />
    </>
  ),
  search: (
    <>
      <circle cx="7" cy="7" r="4.25" />
      <path d="m10.25 10.25 3.5 3.5" />
    </>
  ),
  agent: (
    <>
      <rect x="2.25" y="4.75" width="11.5" height="8.5" rx="2" />
      <path d="M8 4.75V2.25M5.75 8.5v1M10.25 8.5v1" />
    </>
  ),
  verdict: (
    <>
      <rect x="2.75" y="2.75" width="10.5" height="11.5" rx="1.5" />
      <path d="M6 1.75h4v2H6zM5.5 7.5h5M5.5 10.5h3.5" />
    </>
  ),
  check: (
    <>
      <rect x="1.75" y="1.75" width="12.5" height="12.5" rx="2" />
      <path d="m4.75 8.25 2.25 2.25 4.25-4.5" />
    </>
  ),
  play: <path d="M4.5 2.75v10.5L13 8z" />,
  chat: <path d="M2.25 3.25h11.5v8H7l-3.25 2.5v-2.5h-1.5z" />,
  compass: (
    <>
      <circle cx="8" cy="8" r="6.25" />
      <path d="m10.5 5.5-1.5 3.5-3.5 1.5 1.5-3.5z" />
    </>
  ),
  plug: (
    <>
      <path d="M5.5 1.75v3M10.5 1.75v3M3.75 4.75h8.5v2.5a4.25 4.25 0 0 1-8.5 0z" />
      <path d="M8 11.5v2.75" />
    </>
  ),
  clip: <path d="M10.75 4.75 5.5 10a1.6 1.6 0 0 0 2.25 2.25l5.5-5.5a3 3 0 0 0-4.25-4.25L3.5 8a4.4 4.4 0 0 0 6.25 6.25" />,
};

const SHOW_EVENT = "oauth-guide:show-tips";

export function PageTour({ id, steps }: { id: string; steps: TourStep[] }) {
  const [open, setOpen] = useState(false);
  const [i, setI] = useState(0);
  const card = useRef<HTMLDivElement>(null);
  const key = `oauth-guide:tour:${id}`;

  useEffect(() => {
    // Opt-in only: tips open from "Show tips", never on top of the page someone came to read.
    const show = () => {
      setI(0);
      setOpen(true);
    };
    window.addEventListener(SHOW_EVENT, show);
    return () => window.removeEventListener(SHOW_EVENT, show);
  }, [key]);

  const close = useCallback(() => {
    setOpen(false);
    try {
      localStorage.setItem(key, "seen");
    } catch {}
  }, [key]);

  useEffect(() => {
    if (!open) return;
    card.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (e.key === "ArrowRight") setI((n) => Math.min(n + 1, steps.length - 1));
      if (e.key === "ArrowLeft") setI((n) => Math.max(n - 1, 0));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, close, steps.length]);

  if (!open) return null;
  const step = steps[i];
  const last = i === steps.length - 1;

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center p-4 sm:items-center">
      <button type="button" aria-label="Close tips" onClick={close} className="absolute inset-0 bg-ink/25 backdrop-blur-[3px]" />
      <div
        ref={card}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        className="relative w-full max-w-md animate-[fadein_300ms_ease-out] rounded-2xl border border-white/60 bg-white/55 p-6 shadow-[0_10px_50px_rgba(20,32,51,0.28)] ring-1 ring-white/40 backdrop-blur-2xl backdrop-saturate-150 focus:outline-none [&:focus-visible]:outline-none"
      >
        <div className="flex items-center justify-between">
          <p className="text-xs font-medium text-muted">
            What you can do here · {i + 1} of {steps.length}
          </p>
          <button type="button" onClick={close} className="text-sm text-muted hover:text-ink">
            Skip
          </button>
        </div>
        <div key={i} className="mt-4">
          <span aria-hidden className="flex size-10 items-center justify-center rounded-xl border border-white/70 bg-white/60 text-ink shadow-sm">
            <svg viewBox="0 0 16 16" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              {ICONS[step.icon]}
            </svg>
          </span>
          <h2 id="tour-title" className="mt-3 font-display text-xl font-semibold tracking-tight">
            {step.title}
          </h2>
          <p className="mt-1.5 leading-relaxed text-ink/80">{step.body}</p>
        </div>
        <div className="mt-6 flex items-center justify-between">
          <div className="flex gap-1.5" aria-hidden>
            {steps.map((_, n) => (
              <span key={n} className={`h-1.5 rounded-full transition-all ${n === i ? "w-5 bg-ink" : "w-1.5 bg-ink/25"}`} />
            ))}
          </div>
          <div className="flex gap-2">
            {i > 0 && (
              <button type="button" onClick={() => setI(i - 1)} className="rounded-lg border border-white/70 bg-white/50 px-3 py-1.5 text-sm font-medium hover:bg-white/80">
                Back
              </button>
            )}
            <button type="button" onClick={() => (last ? close() : setI(i + 1))} className="rounded-lg bg-ink px-4 py-1.5 text-sm font-medium text-surface hover:bg-ink/90">
              {last ? "Got it" : "Next"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ShowTipsButton() {
  return (
    <button type="button" onClick={() => window.dispatchEvent(new Event(SHOW_EVENT))} className="hover:text-ink">
      Show tips
    </button>
  );
}
