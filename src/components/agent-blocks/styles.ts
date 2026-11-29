// Styles for the agent blocks, kept with the component (rendered once through React's <style>
// hoisting). Theme tokens only. Moves only transform, opacity and stroke-dashoffset.
//
// No-JS and reduced motion get the assembled composition as-is: the pre-assembly state only applies
// under the .js class (set before first paint, see ui/reveal-script) and without reduced motion.

// A damped spring (zeta 0.6) sampled for CSS linear(): about 9% overshoot, settles by the end.
const SPRING =
  "linear(0, 0.031, 0.11, 0.22, 0.346, 0.476, 0.602, 0.717, 0.817, 0.902, 0.969, 1.02, 1.056, 1.079, 1.091, 1.095, 1.092, 1.084, 1.074, 1.062, 1.05, 1.038, 1.027, 1.017, 1.009, 1.003, 0.998, 0.995, 0.993, 0.991, 0.991, 0.991, 0.992, 0.993, 0.994, 0.995, 1)";

export const AGENT_BLOCKS_CSS = `
.ab { --ab-ease: cubic-bezier(0.16, 1, 0.3, 1); --ab-spring: cubic-bezier(0.34, 1.4, 0.64, 1); position: relative; }
@supports (transition-timing-function: linear(0, 1)) { .ab { --ab-spring: ${SPRING}; } }

.ab-stage { container-type: inline-size; }
.ab-wide { display: none; }
@container (min-width: 900px) {
  .ab-wide { display: block; }
  .ab-narrow { display: none; }
}
.ab-box { container-type: inline-size; width: 100%; margin-inline: auto; }
.ab-narrow .ab-box { max-width: 440px; }
.ab-layout {
  position: relative;
  width: 100%;
  --u: calc(100cqw / var(--w));
  font-size: max(11px, calc(var(--fs) * var(--u)));
  line-height: 1.2;
}

/* Wires */
.ab-svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; }
.ab-wire { fill: none; stroke: var(--c-line-2); stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
.ab-wire-soon { stroke-dasharray: 4 5; opacity: 0.9; }
.ab-wire-person { stroke: var(--c-person); }
.ab-nub { fill: var(--c-line-2); }
.ab-nub-core { fill: var(--c-cool); }
.ab-nub-person { fill: var(--c-person); }
.ab-beam path { fill: none; stroke-linecap: round; stroke-linejoin: round; }
.ab-beam-trace { stroke: var(--c-cool); stroke-width: 1.5; stroke-dasharray: 1 1; }
.ab-beam-tail { stroke: var(--c-cool); stroke-width: 3; stroke-dasharray: 0.2 2; opacity: 0.28; }
.ab-beam-head { stroke: var(--c-cool); stroke-width: 3.5; stroke-dasharray: 0.05 2; }

/* Blocks: a face sitting on a lip, like a key on its switch. */
.ab-block {
  position: absolute;
  display: block;
  margin: 0;
  padding: 0;
  border: 0;
  background: none;
  color: var(--c-ink);
  font: inherit;
  text-align: left;
  border-radius: max(5px, calc(8 * var(--u)));
  -webkit-tap-highlight-color: transparent;
  --ab-bg: var(--c-surface);
  --ab-edge: var(--c-line-2);
  --ab-lip: var(--c-line-2);
}
button.ab-block { cursor: pointer; }
.ab-block::before {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: var(--ab-lip);
  transform: translateY(max(3px, calc(4 * var(--u))));
}
.ab-tilt { position: absolute; inset: 0; display: block; border-radius: inherit; }
.ab-face {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: calc(6 * var(--u));
  padding: calc(9 * var(--u)) calc(13 * var(--u));
  border: 1px solid var(--ab-edge);
  border-radius: inherit;
  background: var(--ab-bg);
  overflow: hidden;
  transition: transform 160ms var(--ab-ease);
}
.ab-face > * { position: relative; }
.ab-face::before {
  content: "";
  position: absolute;
  inset: -1px;
  border: 1px solid var(--c-cool);
  border-radius: inherit;
  background: var(--c-cool-soft);
  opacity: 0;
  transition: opacity 220ms var(--ab-ease);
}
@media (hover: hover) {
  .ab-block:hover .ab-face { transform: translateY(calc(-3 * var(--u))); }
}
.ab-block:focus-visible .ab-face, .ab-block[data-pinned] .ab-face { transform: translateY(calc(-3 * var(--u))); }
button.ab-block:active .ab-face { transform: translateY(calc(1 * var(--u))); transition-duration: 90ms; }

.ab-top { display: flex; align-items: center; justify-content: space-between; gap: 0.5em; }
.ab-glyph { width: max(12px, calc(17 * var(--u))); height: max(12px, calc(17 * var(--u))); flex: none; color: var(--c-cool); }
.ab-label { font-weight: 500; letter-spacing: -0.01em; }
.ab-index { font-size: 0.8em; color: var(--c-muted); }
.ab-row .ab-face { flex-direction: row; align-items: center; justify-content: flex-start; gap: calc(8 * var(--u)); padding: calc(7 * var(--u)) calc(10 * var(--u)); }

/* Active tool: tinted, outlined in cool, a light running round its edge. */
.ab-block[data-active] { --ab-lip: color-mix(in oklab, var(--c-cool) 45%, var(--c-paper)); }
.ab-block[data-active] .ab-face::before { opacity: 1; }
.ab-block[data-active] .ab-label { color: var(--c-cool); }
.ab-border-beam { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; }
.ab-border-beam rect { fill: none; stroke: var(--c-cool); stroke-width: 2; stroke-linecap: round; stroke-dasharray: 0.14 0.86; animation: ab-orbit 2.6s linear infinite; }
@keyframes ab-orbit { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
.ab[data-paused] .ab-border-beam rect { animation-play-state: paused; }

/* Planned tools: hatched, dashed, no lip: not built yet. */
.ab-soon { --ab-edge: var(--c-line-2); --ab-bg: var(--c-paper); color: var(--c-muted); }
.ab-soon::before { display: none; }
.ab-soon .ab-face {
  border-style: dashed;
  background-image: repeating-linear-gradient(135deg, transparent 0 5px, color-mix(in oklab, var(--c-line) 75%, transparent) 5px 6px);
}
.ab-soon .ab-glyph { color: var(--c-muted); }
.ab-soon .ab-label { color: var(--c-ink-2); }
.ab-tag { font-size: 0.78em; font-weight: 500; color: var(--c-muted); border: 1px solid var(--c-line-2); border-radius: 4px; padding: 0.1em 0.4em; background: var(--c-paper); white-space: nowrap; }

/* The core: the machine, in cool. */
.ab-core { --ab-bg: var(--c-cool-soft); --ab-edge: var(--c-cool); --ab-lip: color-mix(in oklab, var(--c-cool) 60%, var(--c-paper)); }
.ab-core .ab-face { justify-content: space-between; padding: calc(16 * var(--u)) calc(18 * var(--u)); }
.ab-core .ab-face::before { display: none; }
.ab-core-kicker { font-size: 0.82em; color: var(--c-cool); font-weight: 500; }
.ab-core-title { font-size: 1.5em; font-weight: 500; letter-spacing: -0.02em; }
.ab-cells { display: flex; gap: calc(5 * var(--u)); }
.ab-cell { position: relative; width: calc(14 * var(--u)); height: calc(14 * var(--u)); min-width: 7px; min-height: 7px; border: 1px solid color-mix(in oklab, var(--c-cool) 55%, transparent); border-radius: 2px; }
.ab-cell::after { content: ""; position: absolute; inset: 1px; border-radius: 1px; background: var(--c-cool); opacity: 0.22; transition: opacity 220ms var(--ab-ease); }
.ab-cell[data-done]::after { opacity: 0.5; }
.ab-cell[data-on]::after { opacity: 1; }
.ab-readout { display: flex; align-items: baseline; gap: 0.5em; font-size: 0.86em; color: var(--c-ink-2); min-width: 0; white-space: nowrap; overflow: hidden; }
.ab-readout .measured { color: var(--c-cool); }
.ab-readout-text { overflow: hidden; text-overflow: ellipsis; }

/* You: amber. */
.ab-person { --ab-bg: var(--c-accent-soft); --ab-edge: var(--c-person); --ab-lip: color-mix(in oklab, var(--c-person) 55%, var(--c-paper)); }
.ab-person .ab-face { flex-direction: row; align-items: center; justify-content: flex-start; gap: 0.6em; }
.ab-person .ab-glyph { color: var(--c-person); }
.ab-person .ab-face::before { display: none; }
.ab-person-sub { color: var(--c-ink-2); font-size: 0.86em; }

/* Caption under the composition: what the block in focus does. */
.ab-caption { min-height: 4.4em; }
@container (min-width: 900px) { .ab-caption { min-height: 3em; } }
.ab-caption-in { animation: ab-caption-in 160ms var(--ab-ease) both; }
@keyframes ab-caption-in { from { opacity: 0; } }

/* Assembly: blocks fly in on a spring and snap, then the wires draw from the core. */
.ab-piece { transition: transform 950ms var(--ab-spring), opacity 260ms var(--ab-ease); transition-delay: calc(var(--i, 0) * 34ms); }
.ab-draw { stroke-dasharray: 1; stroke-dashoffset: 0; transition: stroke-dashoffset 620ms cubic-bezier(0.65, 0, 0.35, 1); transition-delay: calc(420ms + var(--i, 0) * 34ms); }
.ab-appear { transition: opacity 420ms var(--ab-ease); transition-delay: calc(700ms + var(--i, 0) * 34ms); }
@media (prefers-reduced-motion: no-preference) {
  .js .ab:not([data-built]) .ab-piece {
    opacity: 0;
    transform: translate(calc(var(--fx, 0) * var(--u)), calc(var(--fy, 0) * var(--u))) scale(0.9);
  }
  .js .ab:not([data-built]) .ab-draw { stroke-dashoffset: 1; }
  .js .ab:not([data-built]) .ab-appear { opacity: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .ab-border-beam, .ab-beam { display: none; }
}
`;
