import type { ElementType } from "react";

// Loading text with a light band passing over it, after Motion Primitives' TextShimmer.
// One hue from the theme's own tokens; reduced motion leaves plain muted text.
export function TextShimmer({ children, as: Tag = "span", className }: { children: string; as?: ElementType; className?: string }) {
  return (
    <Tag
      className={`bg-[linear-gradient(90deg,var(--c-muted)_0%,var(--c-muted)_40%,var(--c-ink)_50%,var(--c-muted)_60%,var(--c-muted)_100%)] bg-[length:200%_100%] bg-clip-text text-transparent motion-safe:animate-[shimmer_1.8s_linear_infinite] ${className ?? ""}`}
    >
      {children}
    </Tag>
  );
}
