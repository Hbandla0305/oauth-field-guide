"use client";

import { useEffect, useId, useRef, useState } from "react";

// Card for supporting detail: how a number was estimated, what an evidence label means, which
// sources back a claim. Opens on hover (desktop) and toggles on tap/click (touch, keyboard);
// Escape or a tap elsewhere closes it.
type Align = "start" | "center" | "end";

// Where the card sits, and the corner it grows from (it opens out of its trigger).
const ALIGN: Record<Align, string> = {
  start: "left-0 origin-top-left",
  center: "left-1/2 -translate-x-1/2 origin-top",
  end: "right-0 origin-top-right",
};

// Opening overshoots a touch, like a spring; closing settles quickly with no bounce.
const OPEN = "visible scale-100 opacity-100 duration-[260ms] ease-[cubic-bezier(0.34,1.45,0.64,1)]";
const CLOSED =
  "invisible scale-[0.94] opacity-0 duration-150 ease-[var(--ease-out-expo)] group-hover/tip:visible group-hover/tip:scale-100 group-hover/tip:opacity-100 group-hover/tip:duration-[260ms] group-hover/tip:ease-[cubic-bezier(0.34,1.45,0.64,1)]";

export function HoverCard({
  trigger,
  children,
  align = "start",
  label,
}: {
  trigger: React.ReactNode;
  children: React.ReactNode;
  align?: Align;
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  return (
    <span ref={ref} className="group/tip relative inline-flex align-middle">
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={id}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((o) => !o);
        }}
        className="inline-flex items-center rounded"
      >
        {trigger}
      </button>
      {/* Hidden with visibility (so screen readers skip it too) until opened; the page clips sideways
          overflow, so a closed card never widens it. It grows out of its trigger with scale and
          opacity only. pt-2 bridges the gap so the pointer can travel into the card. On phones it
          rises from the bottom edge. */}
      <span
        id={id}
        role="tooltip"
        className={`absolute top-full z-50 block pt-2 transition-[opacity,scale,visibility] max-sm:fixed max-sm:inset-x-4 max-sm:top-auto max-sm:bottom-4 max-sm:origin-bottom max-sm:translate-x-0 max-sm:pt-0 motion-reduce:transition-none ${open ? OPEN : CLOSED} ${ALIGN[align]}`}
      >
        <span className="block w-[20rem] rounded-lg bg-ink px-3.5 py-3 text-left text-sm leading-snug font-normal text-surface shadow-lg max-sm:w-full">
          {children}
        </span>
      </span>
    </span>
  );
}

export function InfoTip({ label, children, align = "center" }: { label: string; children: React.ReactNode; align?: Align }) {
  return (
    <HoverCard
      label={label}
      align={align}
      trigger={
        <span className="ml-1.5 inline-flex size-4 items-center justify-center rounded-full border border-muted/50 text-[10px] font-semibold text-muted group-hover/tip:border-ink group-hover/tip:text-ink">
          ?
        </span>
      }
    >
      {children}
    </HoverCard>
  );
}
