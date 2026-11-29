import Link from "next/link";
import type { CSSProperties } from "react";
import type { Difficulty } from "@/lib/guide-schema";
import { DIFFICULTY } from "@/components/difficulty";
import { formatRange } from "@/lib/format";
import { MarqueePause } from "@/components/home/marquee-pause";

export type MarqueeItem = { slug: string; name: string; prod: string; difficulty: Difficulty };

// Difficulty as a status colour on the wait itself, with a mark shaped by how closed it is.
const TONE: Record<Difficulty, { text: string; mark: string }> = {
  trivial: { text: "text-ok", mark: "rounded-full bg-ok" },
  moderate: { text: "text-ink-2", mark: "rounded-full bg-line-2" },
  hard: { text: "text-bad", mark: "rounded-full bg-bad" },
  gated: { text: "text-bad", mark: "rounded-[1px] bg-bad" },
};

function Item({ g, copy }: { g: MarqueeItem; copy?: boolean }) {
  const t = TONE[g.difficulty];
  return (
    <Link
      href={`/guides/${g.slug}`}
      tabIndex={copy ? -1 : undefined}
      className="group mx-1 inline-flex min-h-11 shrink-0 items-center gap-2.5 rounded-[var(--radius-pill)] border border-line bg-surface px-3.5 text-[0.9375rem] whitespace-nowrap transition-colors hover:border-line-2"
    >
      <span aria-hidden className={`size-1.5 shrink-0 ${t.mark}`} />
      <span className="text-ink group-hover:text-person">{g.name}</span>
      <span className={`measured text-sm ${t.text}`}>{formatRange(g.prod)}</span>
      <span className="sr-only">, {DIFFICULTY[g.difficulty].label}</span>
    </Link>
  );
}

// One row: the list and its copy. `order` places them in the single phone track (A, B, A copy, B copy).
function Row({ items, reverse, order }: { items: MarqueeItem[]; reverse?: boolean; order: [number, number] }) {
  return (
    <div className="marquee-row">
      <div className="marquee-row-track" data-reverse={reverse ? "" : undefined} style={{ "--row-duration": `${items.length * 3.2}s` } as CSSProperties}>
        <ul className="marquee-list flex shrink-0" style={{ order: order[0] }}>
          {items.map((g) => (
            <li key={g.slug} className="flex">
              <Item g={g} />
            </li>
          ))}
        </ul>
        {/* The second copy makes the loop seamless. Hidden from assistive tech and the tab order. */}
        <ul aria-hidden className="marquee-dup flex shrink-0" style={{ order: order[1] }}>
          {items.map((g) => (
            <li key={g.slug} className="flex">
              <Item g={g} copy />
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

// Every library provider, drifting past with its any-user wait. Two rows in opposite directions on
// wide screens, one on phones (the same lists, so the page carries each provider only twice).
// Pauses on hover, on focus and with the button; reduced motion gets a still, wrapped sample.
export function Marquee({ items }: { items: MarqueeItem[] }) {
  const half = Math.ceil(items.length / 2);
  return (
    <div data-marquee className="flex flex-col gap-2">
      <div className="marquee py-1">
        <div className="marquee-track" style={{ "--marquee-duration": `${items.length * 3.2}s` } as CSSProperties}>
          <Row items={items.slice(0, half)} order={[1, 3]} />
          <Row items={items.slice(half)} reverse order={[2, 4]} />
        </div>
      </div>
      <div className="mx-auto flex w-full max-w-[1360px] flex-wrap items-center justify-between gap-3 px-5 pt-2 text-sm text-muted sm:px-8">
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span>Any-user wait, by difficulty:</span>
          {(Object.keys(TONE) as Difficulty[]).map((d) => (
            <span key={d} className="inline-flex items-center gap-1.5">
              <span aria-hidden className={`size-1.5 ${TONE[d].mark}`} />
              {DIFFICULTY[d].label}
            </span>
          ))}
        </p>
        <MarqueePause />
      </div>
    </div>
  );
}
