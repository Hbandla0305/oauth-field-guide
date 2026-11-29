"use client";

// Adapted from Magic UI's BorderBeam (MIT, (c) Magic UI,
// https://github.com/magicuidesign/magicui/blob/main/apps/www/registry/magicui/border-beam.tsx).
// Changed: it is never an endless ambient loop. The beam travels the card's edge a set number of
// laps (one by default), either when the card mounts or the first time it comes on screen, then
// stops; amber from our tokens; masks written as inline styles; nothing runs under reduced motion.
// Decorative only.
//
// The sign-in card uses the defaults (one pass on mount that fades in and out). The featured
// pricing plan passes `laps={2} startOnView fade="out"` with a thicker, inset border.
// The agent blocks draw their own SVG border beam (agent-blocks/primitives.tsx); that one is a
// different technique on purpose.
import { motion, useInView, useReducedMotion, type Easing, type MotionStyle } from "motion/react";
import { useRef } from "react";

const DEFAULT_GRADIENT = "linear-gradient(to left, var(--c-accent), color-mix(in oklab, var(--c-accent) 45%, transparent), transparent)";

export function BorderBeam({
  size = 120,
  duration = 3.2,
  delay = 0.4,
  laps = 1,
  borderWidth = 1,
  outset = true,
  gradient = DEFAULT_GRADIENT,
  ease = [0.45, 0, 0.55, 1],
  fade = "in-out",
  startOnView = false,
}: {
  /** Side of the travelling gradient square, in px. */
  size?: number;
  /** Seconds per lap. */
  duration?: number;
  delay?: number;
  laps?: number;
  /** Width of the beam's track, in px. */
  borderWidth?: number;
  /** Sit over the card's own 1px border (-1px inset) rather than inside it. */
  outset?: boolean;
  gradient?: string;
  ease?: Easing | Easing[];
  /** "in-out": fades in, holds, fades out. "out": starts lit and fades out at the very end. */
  fade?: "in-out" | "out";
  /** Wait until half the card is on screen instead of starting on mount. */
  startOnView?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.5 });
  const reduce = useReducedMotion();
  const run = !reduce && (!startOnView || inView);
  const total = duration * laps;

  return (
    <div
      ref={ref}
      aria-hidden
      className="pointer-events-none absolute rounded-[inherit] border-transparent"
      style={{
        inset: outset ? -1 : 0,
        borderWidth,
        mask: "linear-gradient(transparent, transparent) padding-box, linear-gradient(#000, #000) border-box",
        maskComposite: "intersect",
        WebkitMask: "linear-gradient(transparent, transparent) padding-box, linear-gradient(#000, #000) border-box",
        WebkitMaskComposite: "source-in",
      }}
    >
      {run && (
        <motion.div
          className="absolute aspect-square"
          style={{ width: size, offsetPath: `rect(0 auto auto 0 round ${size}px)`, background: gradient } as MotionStyle}
          initial={{ offsetDistance: "0%", opacity: fade === "in-out" ? 0 : 1 }}
          animate={{ offsetDistance: "100%", opacity: fade === "in-out" ? [0, 1, 1, 0] : [1, 1, 0] }}
          transition={{
            offsetDistance: { duration, delay, ease, repeat: laps - 1 },
            opacity: fade === "in-out" ? { duration: total, delay, times: [0, 0.12, 0.8, 1] } : { duration: total, delay, times: [0, 0.9, 1], ease: "easeIn" },
          }}
        />
      )}
    </div>
  );
}
