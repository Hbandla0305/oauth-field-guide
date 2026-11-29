"use client";

import { motion, useReducedMotion } from "motion/react";

const DRAW = { type: "spring", stiffness: 300, damping: 30 } as const;
const INSTANT = { duration: 0 } as const;

// A step's checkbox: a real (keyboard-operable, labelled) checkbox drawn as a square whose tick
// strokes itself in when you check it and retracts when you uncheck it.
export function StepCheck({ checked, onChange, label }: { checked: boolean; onChange: () => void; label: string }) {
  const reduce = useReducedMotion();
  return (
    <span className="relative mt-0.5 inline-flex size-5 shrink-0">
      <input
        type="checkbox"
        checked={checked}
        onChange={onChange}
        aria-label={label}
        className="size-5 cursor-pointer appearance-none rounded-[5px] border-[1.5px] border-line-2 bg-surface transition-[background-color,border-color] duration-200 checked:border-ok checked:bg-ok hover:border-ink checked:hover:border-ok"
      />
      <svg viewBox="0 0 20 20" className="pointer-events-none absolute inset-0 size-5 text-surface" aria-hidden>
        <motion.path
          d="M5.5 10.5l3 3 6-7"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={false}
          animate={{ pathLength: checked ? 1 : 0, opacity: checked ? 1 : 0 }}
          transition={reduce ? INSTANT : { pathLength: { ...DRAW, delay: checked ? 0.05 : 0 }, opacity: { duration: checked ? 0.05 : 0.15, delay: checked ? 0.05 : 0.1 } }}
        />
      </svg>
    </span>
  );
}

// Progress through the steps as a ring that fills to the new share; complete, it draws a tick.
export function ProgressRing({ value, complete }: { value: number; complete: boolean }) {
  const reduce = useReducedMotion();
  return (
    <svg viewBox="0 0 36 36" className="size-9 shrink-0" aria-hidden>
      <circle cx="18" cy="18" r="15" fill="none" stroke="var(--c-line)" strokeWidth="3.5" />
      <g transform="rotate(-90 18 18)">
        <motion.circle
          cx="18"
          cy="18"
          r="15"
          fill="none"
          stroke="var(--c-ok)"
          strokeWidth="3.5"
          strokeLinecap="round"
          initial={false}
          animate={{ pathLength: value, opacity: value > 0 ? 1 : 0 }}
          transition={reduce ? INSTANT : { pathLength: { type: "spring", stiffness: 140, damping: 22 }, opacity: { duration: 0.15 } }}
        />
      </g>
      <motion.path
        d="M12.5 18.5l4 4 7-8"
        fill="none"
        stroke="var(--c-ok)"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={false}
        animate={{ pathLength: complete ? 1 : 0, opacity: complete ? 1 : 0 }}
        transition={reduce ? INSTANT : { pathLength: { ...DRAW, delay: complete ? 0.35 : 0 }, opacity: { duration: 0.1, delay: complete ? 0.35 : 0 } }}
      />
    </svg>
  );
}
