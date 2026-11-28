"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Children, useEffect, useState, type ReactNode } from "react";

// Cycles through its children, after Motion Primitives' TextLoop. Pauses while hovered or
// focused, and offers a visible pause control because it moves for longer than 5 seconds.
export function TextLoop({ children, interval = 6000, className, label }: { children: ReactNode; interval?: number; className?: string; label: string }) {
  const items = Children.toArray(children);
  const [i, setI] = useState(0);
  const [hold, setHold] = useState(false);
  const [paused, setPaused] = useState(false);
  const reduce = useReducedMotion();

  useEffect(() => {
    if (hold || paused || items.length < 2) return;
    const id = setInterval(() => setI((n) => (n + 1) % items.length), interval);
    return () => clearInterval(id);
  }, [hold, paused, items.length, interval]);

  return (
    <div
      className={className}
      onMouseEnter={() => setHold(true)}
      onMouseLeave={() => setHold(false)}
      onFocus={() => setHold(true)}
      onBlur={() => setHold(false)}
    >
      <div className="relative grid overflow-hidden" aria-live="polite" aria-label={label}>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div
            key={i}
            className="col-start-1 row-start-1"
            initial={reduce ? { opacity: 0 } : { y: 16, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={reduce ? { opacity: 0 } : { y: -16, opacity: 0 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
          >
            {items[i]}
          </motion.div>
        </AnimatePresence>
      </div>
      {items.length > 1 && (
        <div className="mt-3 flex gap-4 text-sm">
          <button type="button" onClick={() => setI((n) => (n + 1) % items.length)} className="font-medium text-ink underline decoration-line-2 underline-offset-4 hover:text-person">
            Next
          </button>
          <button type="button" onClick={() => setPaused((p) => !p)} aria-pressed={paused} className="text-muted hover:text-ink">
            {paused ? "Resume" : "Pause"}
          </button>
        </div>
      )}
    </div>
  );
}
