"use client";

import { motion } from "motion/react";
import { useEffect, useState } from "react";

const KEY = "oauth-pilot:mode";
type Mode = "system" | "light" | "dark";
const MODES: Mode[] = ["system", "light", "dark"];
const LABEL: Record<Mode, string> = { system: "System", light: "Light", dark: "Dark" };

// Runs before first paint (inlined in the layout) so the page never flashes the wrong mode.
export const MODE_SCRIPT = `try{var m=localStorage.getItem("${KEY}");if(m==="light"||m==="dark")document.documentElement.dataset.mode=m}catch(e){}`;

// System, light or dark. The selected pill slides between options.
export function ModeSwitch() {
  const [mode, setMode] = useState<Mode>("system");

  useEffect(() => {
    const m = document.documentElement.dataset.mode;
    if (m === "light" || m === "dark") setMode(m);
  }, []);

  function choose(m: Mode) {
    setMode(m);
    const root = document.documentElement;
    if (m === "system") delete root.dataset.mode;
    else root.dataset.mode = m;
    try {
      if (m === "system") localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, m);
    } catch {}
  }

  return (
    <div role="radiogroup" aria-label="Colour mode" className="inline-flex rounded-[var(--radius-pill)] border border-line p-0.5">
      {MODES.map((m) => (
        <button
          key={m}
          type="button"
          role="radio"
          aria-checked={mode === m}
          onClick={() => choose(m)}
          className={`relative min-h-9 rounded-[4px] px-3 text-sm ${mode === m ? "text-ink" : "text-muted hover:text-ink"}`}
        >
          {mode === m && <motion.span layoutId="mode-pill" className="absolute inset-0 rounded-[4px] bg-faint" transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }} />}
          <span className="relative">{LABEL[m]}</span>
        </button>
      ))}
    </div>
  );
}
