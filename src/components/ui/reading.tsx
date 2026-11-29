"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";

// A measured value that rolls to its new reading when its source changes: the old value leaves
// upward, the new one arrives from below. Used for wait times that change as you pick. Pass
// live={false} while the value changes on its own, so screen readers are not interrupted.
export function Reading({ value, className, live = true }: { value: string; className?: string; live?: boolean }) {
  const reduce = useReducedMotion();
  return (
    <span className={`relative inline-grid overflow-hidden align-bottom ${className ?? ""}`} aria-live={live ? "polite" : "off"}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={value}
          className="col-start-1 row-start-1 whitespace-nowrap"
          initial={reduce ? { opacity: 0 } : { y: "70%", opacity: 0, filter: "blur(6px)" }}
          animate={{ y: 0, opacity: 1, filter: "blur(0px)" }}
          exit={reduce ? { opacity: 0 } : { y: "-70%", opacity: 0, filter: "blur(6px)" }}
          transition={{ duration: reduce ? 0.12 : 0.42, ease: [0.16, 1, 0.3, 1] }}
        >
          {value}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}
