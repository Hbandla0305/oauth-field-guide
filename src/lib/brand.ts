// The OAuth Pilot mark ("pilot core", from the brand kit): the agent's blue core wired to two tool
// blocks, with the person's amber block on top. The agent works; you say yes.
// One geometry, drawn by the site header (theme tokens), the favicon, the app icon and share images.

export const BRAND = {
  light: { amber: "#f2b036", core: "#0465af", window: "#ddf0ff", tool: "#17130f", wire: "#5a544f", paper: "#f9f7f3" },
  dark: { amber: "#f7b83d", core: "#6ebcfc", window: "#0d1013", tool: "#eceff2", wire: "#9da2a8", paper: "#0d1013" },
} as const;

export type MarkColors = { amber: string; core: string; window: string; tool: string; wire: string };

// 32x32 geometry. `simple` drops the wires and window for sizes of 16px and below.
export const MARK = {
  viewBox: "0 0 32 32",
  wires: "M16 8.5v4.5M6 19h3.5M22.5 19H26",
  you: { x: 12.5, y: 2.5, width: 7, height: 6, rx: 1.8 },
  core: { x: 9.5, y: 13, width: 13, height: 12, rx: 3.2 },
  window: { x: 12.5, y: 17.5, width: 7, height: 3, rx: 1.5 },
  toolLeft: { x: 1.5, y: 16.5, width: 4.5, height: 5, rx: 1.4 },
  toolRight: { x: 26, y: 16.5, width: 4.5, height: 5, rx: 1.4 },
} as const;

// The mark as a standalone SVG string (favicon). Colours follow the browser's light or dark theme.
export function markSvg(): string {
  const l = BRAND.light;
  const d = BRAND.dark;
  const r = (k: keyof typeof MARK, cls: string) => {
    const b = MARK[k] as { x: number; y: number; width: number; height: number; rx: number };
    return `<rect class="${cls}" x="${b.x}" y="${b.y}" width="${b.width}" height="${b.height}" rx="${b.rx}"/>`;
  };
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${MARK.viewBox}"><style>.a{fill:${l.amber}}.c{fill:${l.core}}.w{fill:${l.window}}.t{fill:${l.tool}}.l{stroke:${l.wire}}@media (prefers-color-scheme:dark){.a{fill:${d.amber}}.c{fill:${d.core}}.w{fill:${d.window}}.t{fill:${d.tool}}.l{stroke:${d.wire}}}</style><path class="l" d="${MARK.wires}" stroke-width="1.6" stroke-linecap="round" fill="none"/>${r("you", "a")}${r("core", "c")}${r("window", "w")}${r("toolLeft", "t")}${r("toolRight", "t")}</svg>`;
}
