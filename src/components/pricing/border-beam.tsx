"use client";

// Adapted from Magic UI's BorderBeam (github.com/magicuidesign/magicui, MIT, © Magic UI).
// Changes: amber only (the person's colour, on the one recommended plan), and it is not a loop: the
// beam travels the border twice when the card first comes on screen, then stops. Nothing runs
// under reduced motion or off screen.
import { motion, useInView, useReducedMotion, type MotionStyle } from "motion/react";
import { useRef } from "react";

export function BorderBeam({ size = 90, duration = 3.2, laps = 2 }: { size?: number; duration?: number; laps?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.5 });
  const reduce = useReducedMotion();
  const run = inView && !reduce;

  return (
    <div
      ref={ref}
      aria-hidden
      className="pointer-events-none absolute inset-0 rounded-[inherit] border-(length:--beam-width) border-transparent mask-[linear-gradient(transparent,transparent),linear-gradient(#000,#000)] mask-intersect [mask-clip:padding-box,border-box]"
      style={{ "--beam-width": "1.5px" } as React.CSSProperties}
    >
      {run && (
        <motion.div
          className="absolute aspect-square bg-linear-to-l from-(--c-accent) via-(--c-person) to-transparent"
          style={{ width: size, offsetPath: `rect(0 auto auto 0 round ${size}px)` } as MotionStyle}
          initial={{ offsetDistance: "0%", opacity: 1 }}
          animate={{ offsetDistance: "100%", opacity: [1, 1, 0] }}
          transition={{ offsetDistance: { duration, ease: "linear", repeat: laps - 1 }, opacity: { duration: duration * laps, times: [0, 0.9, 1], ease: "easeIn" } }}
        />
      )}
    </div>
  );
}
