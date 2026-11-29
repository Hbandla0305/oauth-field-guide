"use client";

import { useEffect } from "react";

declare global {
  interface Window {
    __oauthPilotReveal?: boolean;
  }
}

// Reveals each [data-reveal] section once as it enters the viewport by adding .is-in. The CSS that
// hides them only applies under .js and without reduced motion, so this is purely additive.
// Mounted by the route template, so it rescans on every navigation.
export function RevealObserver() {
  useEffect(() => {
    window.__oauthPilotReveal = true;
    const els = Array.from(document.querySelectorAll<HTMLElement>("[data-reveal]:not(.is-in)"));
    if (!els.length) return;
    if (!("IntersectionObserver" in window)) {
      els.forEach((el) => el.classList.add("is-in"));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          e.target.classList.add("is-in");
          io.unobserve(e.target);
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.08 },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);
  return null;
}
