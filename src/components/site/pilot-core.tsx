import { MARK, type MarkColors } from "@/lib/brand";

// The pilot core mark. Defaults to the site's theme tokens so it follows light and dark mode;
// pass `colors` for fixed renderings (share images, app icon).
const TOKENS: MarkColors = { amber: "var(--c-accent)", core: "var(--c-cool)", window: "var(--c-cool-soft)", tool: "var(--c-ink)", wire: "var(--c-muted)" };

export function PilotCore({ size = 24, colors = TOKENS, simple = false, title }: { size?: number | string; colors?: MarkColors; simple?: boolean; title?: string }) {
  return (
    <svg width={size} height={size} viewBox={MARK.viewBox} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      {!simple && <path d={MARK.wires} stroke={colors.wire} strokeWidth="1.6" strokeLinecap="round" fill="none" />}
      <rect {...MARK.you} fill={colors.amber} />
      <rect {...MARK.core} fill={colors.core} />
      {!simple && <rect {...MARK.window} fill={colors.window} />}
      <rect {...MARK.toolLeft} fill={colors.tool} />
      <rect {...MARK.toolRight} fill={colors.tool} />
    </svg>
  );
}
