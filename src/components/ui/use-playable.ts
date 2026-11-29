"use client";

import { useInView } from "motion/react";
import { useEffect, useState, type RefObject } from "react";

// Whether a self-running demo may move right now: on screen, tab visible, and the person has not
// asked for reduced motion. `seen` stays true once the element has been on screen.
export function usePlayable(ref: RefObject<Element | null>, amount = 0.3) {
  const inView = useInView(ref, { amount });
  // Read after mount (not during render) so the first client render matches the server HTML.
  const [reduce, setReduce] = useState(false);
  const [visible, setVisible] = useState(true);
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    const on = () => setVisible(document.visibilityState === "visible");
    on();
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, []);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setReduce(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  useEffect(() => {
    if (inView) setSeen(true);
  }, [inView]);

  return { play: inView && visible && !reduce, seen, reduce, inView };
}
