"use client";

// Adapted from Motion Primitives' TransitionPanel (MIT, (c) Julien Thibeaut,
// https://github.com/ibelick/motion-primitives/blob/main/components/core/transition-panel.tsx).
// Changed: every panel stays mounted in one grid cell instead of popLayout, so the container keeps
// the height of the tallest panel and nothing below it moves when the step changes. Hidden panels
// are inert and hidden from assistive tech. Reduced motion collapses to a 150ms crossfade.
import { motion, useReducedMotion, type Transition } from "motion/react";
import { Children, type ReactNode } from "react";

type Pose = { opacity: number; x?: number; y?: number; filter?: string };

export function TransitionPanel({
  children,
  activeIndex,
  className,
  variants = { enter: { opacity: 0, x: 16, filter: "blur(3px)" }, center: { opacity: 1, x: 0, filter: "blur(0px)" }, exit: { opacity: 0, x: -16, filter: "blur(3px)" } },
  transition = { duration: 0.32, ease: [0.16, 1, 0.3, 1] },
}: {
  children: ReactNode;
  activeIndex: number;
  className?: string;
  variants?: { enter: Pose; center: Pose; exit: Pose };
  transition?: Transition;
}) {
  const reduce = useReducedMotion();
  const panels = Children.toArray(children);
  return (
    <div className={`grid ${className ?? ""}`}>
      {panels.map((panel, i) => {
        const on = i === activeIndex;
        // Panels before the active one have left; panels after it are waiting to enter.
        const pose = on ? variants.center : i < activeIndex ? variants.exit : variants.enter;
        const target = reduce ? { opacity: pose.opacity } : pose;
        return (
          <motion.div
            key={i}
            initial={false}
            animate={target}
            // The incoming panel waits for the outgoing one to clear (exit at about 65% of the enter).
            transition={reduce ? { duration: 0.15 } : on ? { ...transition, delay: 0.08 } : { duration: 0.2, ease: [0.7, 0, 0.84, 0] }}
            style={{ pointerEvents: on ? "auto" : "none" }}
            inert={!on}
            aria-hidden={!on || undefined}
            className="col-start-1 row-start-1 flex min-w-0 flex-col"
          >
            {panel}
          </motion.div>
        );
      })}
    </div>
  );
}
