import type { CSSProperties, ElementType } from "react";

// Word-by-word entrance for a headline, after Motion Primitives' TextEffect ("blur" preset).
// Pure CSS and self-running: the words are in the server HTML and finish appearing even if
// scripts never load. Reduced motion shows them at once (globals.css).
export function TextReveal({ text, as: Tag = "span", className, delay = 0, step = 55 }: { text: string; as?: ElementType; className?: string; delay?: number; step?: number }) {
  const words = text.split(" ");
  return (
    <Tag className={className} aria-label={text}>
      {words.map((w, i) => (
        <span key={i} aria-hidden className="inline-block whitespace-pre">
          <span
            className="inline-block animate-[word-in_620ms_var(--ease-out-expo)_both]"
            style={{ animationDelay: `${delay + i * step}ms` } as CSSProperties}
          >
            {w}
          </span>
          {i < words.length - 1 ? " " : ""}
        </span>
      ))}
    </Tag>
  );
}
