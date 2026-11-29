"use client";

// Adapted from Motion Primitives' AnimatedBackground (github.com/ibelick/motion-primitives, MIT,
// © Julien Thibeaut). Changes: no cloneElement; the list renders its own items through a render
// prop. The highlight follows focus as well as hover (keyboard first), slides by layout transform
// over 220ms with our ease-out, and is a faint surface step, never a colour.
import { AnimatePresence, motion } from "motion/react";
import { useId, useState, type ReactNode } from "react";

export function HoverHighlight<T>({ items, getKey, render, className, itemClassName }: { items: T[]; getKey: (item: T) => string; render: (item: T, index: number) => ReactNode; className?: string; itemClassName?: string }) {
  const [active, setActive] = useState<string | null>(null);
  const group = useId();
  return (
    <ul className={className} onPointerLeave={() => setActive(null)} onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setActive(null)}>
      {items.map((item, i) => {
        const key = getKey(item);
        return (
          <li key={key} className={`relative ${itemClassName ?? ""}`} onPointerEnter={() => setActive(key)} onFocus={() => setActive(key)}>
            <AnimatePresence initial={false}>
              {active === key && (
                <motion.span
                  layoutId={`hl-${group}`}
                  aria-hidden
                  className="absolute inset-0 rounded-[6px] bg-faint"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0, transition: { duration: 0.14, ease: [0.7, 0, 0.84, 0] } }}
                  transition={{ type: "tween", duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                />
              )}
            </AnimatePresence>
            <div className="relative">{render(item, i)}</div>
          </li>
        );
      })}
    </ul>
  );
}
