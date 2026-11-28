"use client";

import { motion } from "motion/react";
import { useEffect, useState } from "react";

// The guide's table of contents. Tracks which section is in view; a marker slides to it.
export function OnThisPage({ items }: { items: { id: string; label: string; count?: number }[] }) {
  const [active, setActive] = useState(items[0]?.id);

  useEffect(() => {
    const seen = new Map<string, boolean>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) seen.set(e.target.id, e.isIntersecting);
        const first = items.find((i) => seen.get(i.id));
        if (first) setActive(first.id);
      },
      { rootMargin: "-20% 0px -55% 0px" },
    );
    for (const i of items) {
      const el = document.getElementById(i.id);
      if (el) io.observe(el);
    }
    return () => io.disconnect();
  }, [items]);

  return (
    <nav aria-label="On this page" className="sticky top-6">
      <p className="text-sm text-muted">On this page</p>
      <ul className="mt-3 border-l border-line">
        {items.map((i) => (
          <li key={i.id} className="relative">
            {active === i.id && <motion.span layoutId="toc-marker" className="absolute top-0 -left-px h-full w-0.5 bg-ink" transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }} aria-hidden />}
            <a
              href={`#${i.id}`}
              aria-current={active === i.id ? "location" : undefined}
              className={`flex min-h-9 items-center justify-between gap-3 pl-4 text-[0.9375rem] ${active === i.id ? "text-ink" : "text-muted hover:text-ink"}`}
            >
              {i.label}
              {i.count !== undefined && <span className="measured text-xs text-muted">{i.count}</span>}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
