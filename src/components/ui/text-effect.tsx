"use client";

// Adapted from Motion Primitives' TextEffect (MIT, (c) Julien Thibeaut,
// https://github.com/ibelick/motion-primitives/blob/main/components/core/text-effect.tsx), the
// "fade-in-blur" preset, per word. Changed: the first render is static (the server's text is visible
// without scripts and never waits on hydration); only a later change of text plays, words staggered
// 40ms with a small lift and blur; the full text is one accessible string; reduced motion crossfades.
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";

export function TextEffect({ children, className }: { children: string; className?: string }) {
  const reduce = useReducedMotion();
  const first = useRef(true);
  useEffect(() => {
    first.current = false;
  }, []);
  const animateIn = !first.current;
  const words = children.split(" ");

  return (
    <span className={className}>
      <span className="sr-only">{children}</span>
      <span aria-hidden key={children}>
        {words.map((w, i) => (
          <motion.span
            key={i}
            className="inline-block whitespace-pre"
            initial={animateIn ? (reduce ? { opacity: 0 } : { opacity: 0, y: "0.3em", filter: "blur(6px)" }) : false}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            transition={reduce ? { duration: 0.15 } : { duration: 0.42, ease: [0.16, 1, 0.3, 1], delay: i * 0.04 }}
          >
            {i < words.length - 1 ? `${w} ` : w}
          </motion.span>
        ))}
      </span>
    </span>
  );
}
