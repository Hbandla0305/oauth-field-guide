"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { usePlayable } from "@/components/ui/use-playable";
import { COMPACT_IDS, CORE_CAPTION, PERSON_CAPTION, PLANNED, SHIPPED, type GlyphId, type Tool } from "./data";
import { Glyph } from "./glyphs";
import { COMPACT, NARROW, WIDE, route, type Box, type Layout, type Slot } from "./layout";
import { Beam, SvgBorderBeam, Tilt } from "./primitives";
import { AGENT_BLOCKS_CSS } from "./styles";

/*
  The agent, drawn as building blocks: a core in cool (the machine), a block per tool wired to it,
  planned tools hatched and dashed, and you in amber, wired in above.

  Server HTML is the assembled composition, so it reads without scripts. With scripts and motion
  allowed, the blocks spring in the first time it scrolls into view and the wires draw out from the
  core; then a pulse runs to one tool at a time while that tool's block lights up. The loop stops
  off screen, in a hidden tab, while a block is hovered, focused or pinned, and with the pause
  control. Reduced motion shows the assembled state and never loops.
*/

const STEP_MS = 3200;
const FIRST_MS = 1500;

const pct = (n: number, of: number) => `${(n / of) * 100}%`;
const pad = (n: number) => String(n).padStart(2, "0");

function boxStyle(b: Box, L: Layout, i: number, from: [number, number] = [0, 0]): CSSProperties {
  return { left: pct(b.x, L.w), top: pct(b.y, L.h), width: pct(b.w, L.w), height: pct(b.h, L.h), "--i": i, "--fx": from[0], "--fy": from[1] } as CSSProperties;
}

function Styles() {
  return (
    <style href="agent-blocks" precedence="default">
      {AGENT_BLOCKS_CSS}
    </style>
  );
}

// One block. A button where the composition is interactive, a plain span otherwise.
function Block({
  className,
  style,
  interactive,
  describedBy,
  label,
  active,
  pinned,
  onHold,
  onPin,
  children,
}: {
  className: string;
  style: CSSProperties;
  interactive: boolean;
  describedBy?: string;
  label: string;
  active?: boolean;
  pinned?: boolean;
  onHold?: (on: boolean) => void;
  onPin?: () => void;
  children: ReactNode;
}) {
  const face = (
    <Tilt className="ab-tilt" factor={interactive ? 5 : 0}>
      <span className="ab-face">
        {children}
        {active && <SvgBorderBeam />}
      </span>
    </Tilt>
  );
  if (!interactive) {
    return (
      <span className={`ab-block ab-piece ${className}`} style={style} data-active={active || undefined}>
        {face}
      </span>
    );
  }
  return (
    <button
      type="button"
      className={`ab-block ab-piece ${className}`}
      style={style}
      aria-label={label}
      aria-describedby={describedBy}
      data-active={active || undefined}
      data-pinned={pinned || undefined}
      onPointerEnter={() => onHold?.(true)}
      onPointerLeave={() => onHold?.(false)}
      onFocus={() => onHold?.(true)}
      onBlur={() => onHold?.(false)}
      onClick={onPin}
    >
      {face}
    </button>
  );
}

type Focus = GlyphId | "core" | null;

type CompositionProps = {
  L: Layout;
  variant: "wide" | "narrow" | "compact";
  shipped: Tool[];
  planned: Tool[];
  active: number;
  live: boolean;
  pulse: number;
  pinned: Focus;
  interactive: boolean;
  idFor: (id: string) => string;
  onHold: (id: Focus, on: boolean) => void;
  onPin: (id: Focus) => void;
};

function Composition({ L, variant, shipped, planned, active, live, pulse, pinned, interactive, idFor, onHold, onPin }: CompositionProps) {
  const r = variant === "compact" ? 6 : 10;
  const wires = (slots: Slot[]) => slots.map((s) => route(s.wire, r));
  const shippedD = wires(L.shipped);
  const plannedD = wires(L.planned);
  const nub = variant === "compact" ? 4 : 6;
  const ends = [...L.shipped, ...L.planned];
  const activeTool = active >= 0 ? shipped[active] : null;
  const compact = variant === "compact";
  const total = shipped.length;
  let i = 0;
  const next = () => i++;

  return (
    <div className="ab-layout" style={{ aspectRatio: `${L.w} / ${L.h}`, "--w": L.w, "--fs": L.fs } as CSSProperties}>
      <svg className="ab-svg" viewBox={`0 0 ${L.w} ${L.h}`} aria-hidden>
        {L.person && <path d={route(L.person.wire, r)} className="ab-wire ab-wire-person ab-draw" pathLength={1} style={{ "--i": 0 } as CSSProperties} />}
        {plannedD.map((d, k) => (
          <path key={`p${k}`} d={d} className="ab-wire ab-wire-soon ab-appear" style={{ "--i": k } as CSSProperties} />
        ))}
        {shippedD.map((d, k) => (
          <path key={`s${k}`} d={d} className="ab-wire ab-draw" pathLength={1} style={{ "--i": k } as CSSProperties} />
        ))}
        {/* Sockets where each wire meets a block, and ports on the core. */}
        <g className="ab-appear" style={{ "--i": 4 } as CSSProperties}>
          {ends.map((s, k) => {
            const [sx, sy] = s.wire[0];
            const [ex, ey] = s.wire[s.wire.length - 1];
            return (
              <g key={k}>
                <rect className="ab-nub-core" x={sx - nub / 3} y={sy - nub / 3} width={(nub * 2) / 3} height={(nub * 2) / 3} rx={1} />
                <rect className="ab-nub" x={ex - nub / 2} y={ey - nub / 2} width={nub} height={nub} rx={1.5} />
              </g>
            );
          })}
          {L.person && <rect className="ab-nub-person" x={L.person.wire[0][0] - nub / 2} y={L.person.wire[0][1] - nub / 2} width={nub} height={nub} rx={1.5} />}
        </g>
        {active >= 0 && live && <Beam key={`${active}-${pulse}`} d={shippedD[active]} />}
      </svg>

      {L.person && (
        <Block
          className="ab-person"
          style={boxStyle(L.person.box, L, next(), L.person.from)}
          interactive={interactive}
          label="You"
          describedBy={idFor("person")}
          pinned={pinned === "person"}
          onHold={(on) => onHold("person", on)}
          onPin={() => onPin("person")}
        >
          <Glyph id="person" className="ab-glyph" />
          <span className="ab-label">You</span>
          <span className="ab-person-sub">say yes first</span>
        </Block>
      )}

      <Block
        className="ab-core"
        style={boxStyle(L.core, L, next())}
        interactive={interactive}
        label="The agent"
        describedBy={idFor("core")}
        pinned={pinned === "core"}
        onHold={(on) => onHold("core", on)}
        onPin={() => onPin("core")}
      >
        <span className="flex flex-col gap-[0.2em]">
          {!compact && <span className="ab-core-kicker">OAuth Pilot</span>}
          <span className="ab-core-title">The agent</span>
        </span>
        <span className="ab-cells" aria-hidden>
          {shipped.map((t, k) => (
            <span key={t.id} className="ab-cell" data-on={k === active || undefined} data-done={(active >= 0 && k < active) || undefined} />
          ))}
        </span>
        <span className="ab-readout" aria-hidden>
          {activeTool ? (
            <>
              <span className="measured">
                {pad(active + 1)}/{pad(total)}
              </span>
              {!compact && <span className="ab-readout-text">{activeTool.doing}</span>}
            </>
          ) : (
            <>
              <span className="measured">{pad(total)}</span>
              <span className="ab-readout-text">tools ready</span>
            </>
          )}
        </span>
      </Block>

      {shipped.map((t, k) => (
        <Block
          key={t.id}
          className={compact ? "ab-row" : ""}
          style={boxStyle(L.shipped[k].box, L, next(), L.shipped[k].from)}
          interactive={interactive}
          label={t.label}
          describedBy={idFor(t.id)}
          active={k === active}
          pinned={pinned === t.id}
          onHold={(on) => onHold(t.id, on)}
          onPin={() => onPin(t.id)}
        >
          {compact ? (
            <>
              <Glyph id={t.id} className="ab-glyph" />
              <span className="ab-label">{t.short}</span>
            </>
          ) : (
            <>
              <span className="ab-top">
                <Glyph id={t.id} className="ab-glyph" />
                <span className="ab-index measured" aria-hidden>
                  {k === active ? "run" : pad(k + 1)}
                </span>
              </span>
              <span className="ab-label">{t.label}</span>
            </>
          )}
        </Block>
      ))}

      {planned.map((t, k) => (
        <Block
          key={t.id}
          className="ab-soon"
          style={boxStyle(L.planned[k].box, L, next(), L.planned[k].from)}
          interactive={interactive}
          label={`${t.label}, coming soon`}
          describedBy={idFor(t.id)}
          pinned={pinned === t.id}
          onHold={(on) => onHold(t.id, on)}
          onPin={() => onPin(t.id)}
        >
          <span className="ab-top">
            <Glyph id={t.id} className="ab-glyph" />
            <span className="ab-tag">Coming soon</span>
          </span>
          <span className="ab-label">{t.label}</span>
        </Block>
      ))}
    </div>
  );
}

// Drives assembly and the idle loop for one composition.
function useAgentLoop(count: number, interactive: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const { play, seen, reduce } = usePlayable(ref, 0.2);
  const [mounted, setMounted] = useState(false);
  const [built, setBuilt] = useState(false);
  const [active, setActive] = useState(-1);
  const [pulse, setPulse] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hold, setHold] = useState<Focus>(null);
  const [pinned, setPinned] = useState<Focus>(null);

  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (seen || reduce) setBuilt(true);
  }, [seen, reduce]);
  useEffect(() => {
    if (reduce) setActive(-1);
  }, [reduce]);

  const live = built && play && !paused && (!interactive || (hold === null && pinned === null));
  useEffect(() => {
    if (!live) return;
    const t = setTimeout(
      () => {
        setActive((a) => (a + 1) % count);
        setPulse((p) => p + 1);
      },
      active < 0 ? FIRST_MS : STEP_MS,
    );
    return () => clearTimeout(t);
  }, [live, active, count]);

  return {
    ref,
    mounted,
    built,
    reduce,
    live,
    active: reduce ? -1 : active,
    pulse,
    paused,
    setPaused,
    hold,
    pinned,
    onHold: (id: Focus, on: boolean) => setHold((h) => (on ? id : h === id ? null : h)),
    onPin: (id: Focus) => setPinned((p) => (p === id ? null : id)),
  };
}

function PauseButton({ paused, onToggle, label }: { paused: boolean; onToggle: () => void; label: string }) {
  return (
    <button type="button" aria-pressed={paused} onClick={onToggle} className="inline-flex min-h-9 items-center gap-2 rounded-[var(--radius-pill)] px-2 text-sm whitespace-nowrap font-medium text-ink-2 hover:bg-faint hover:text-ink motion-reduce:hidden">
      <svg viewBox="0 0 12 12" className="size-3" aria-hidden>
        {paused ? (
          <path d="M3 2l7 4-7 4z" fill="currentColor" />
        ) : (
          <>
            <rect x="2.5" y="2" width="2.2" height="8" rx="0.6" fill="currentColor" />
            <rect x="7.3" y="2" width="2.2" height="8" rx="0.6" fill="currentColor" />
          </>
        )}
      </svg>
      {paused ? `Play the ${label}` : `Pause the ${label}`}
    </button>
  );
}

const ALL: Record<string, { label: string; caption: string }> = Object.fromEntries([
  ["core", { label: "The agent", caption: CORE_CAPTION }],
  ["person", { label: "You", caption: PERSON_CAPTION }],
  ...[...SHIPPED, ...PLANNED].map((t) => [t.id, { label: t.label, caption: t.caption }]),
]);

/**
 * The full composition: the agent core, a block for each shipped tool, the planned tools marked
 * "Coming soon", and you. Every block is a button: hover, focus or press it to read what it does.
 */
export function AgentBlocks({ className }: { className?: string }) {
  const uid = useId();
  const s = useAgentLoop(SHIPPED.length, true);
  const idFor = (id: string) => `${uid}-d-${id}`;
  const shown = s.hold ?? s.pinned ?? (s.active >= 0 ? SHIPPED[s.active].id : null);
  const cap = shown ? ALL[shown] : null;

  const common = {
    shipped: SHIPPED,
    planned: PLANNED,
    active: s.active,
    live: s.live,
    pulse: s.pulse,
    pinned: s.pinned,
    interactive: true,
    idFor,
    onHold: s.onHold,
    onPin: s.onPin,
  };

  return (
    <div ref={s.ref} className={`ab ${className ?? ""}`} data-built={s.built || undefined} data-paused={!s.live || undefined}>
      <Styles />
      <ul className="sr-only">
        <li>The agent: {CORE_CAPTION}</li>
        {SHIPPED.map((t) => (
          <li key={t.id}>
            {t.label}: {t.caption}
          </li>
        ))}
        {PLANNED.map((t) => (
          <li key={t.id}>
            {t.label} (coming soon): {t.caption.replace(/^Coming soon\. /, "")}
          </li>
        ))}
        <li>You: {PERSON_CAPTION}</li>
      </ul>
      {Object.entries(ALL).map(([id, v]) => (
        <span key={id} id={idFor(id)} hidden>
          {v.caption}
        </span>
      ))}

      <div className="ab-stage">
        <div className="flex min-h-9 flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <p className="text-sm text-muted" aria-hidden>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block size-2.5 rounded-[2px] border border-line-2 bg-surface" /> Ships today
            </span>
            <span className="ml-4 inline-flex items-center gap-1.5 whitespace-nowrap">
              <span className="inline-block size-2.5 rounded-[2px] border border-dashed border-line-2" /> Coming soon
            </span>
          </p>
          {s.mounted && !s.reduce && <PauseButton paused={s.paused} onToggle={() => s.setPaused((p) => !p)} label="agent" />}
        </div>
        <div className="ab-wide mt-4">
          <div className="ab-box">
            <Composition L={WIDE} variant="wide" {...common} />
          </div>
        </div>
        <div className="ab-narrow mt-4">
          <div className="ab-box">
            <Composition L={NARROW} variant="narrow" {...common} />
          </div>
        </div>
        <p className="ab-caption mx-auto mt-8 max-w-[68ch] text-center text-[0.9375rem]" aria-hidden>
          {cap ? (
            <span key={shown} className="ab-caption-in block">
              <span className="font-medium text-ink">{cap.label}.</span> <span className="text-muted">{cap.caption}</span>
            </span>
          ) : (
            <span className="block text-muted">Point at a block, or tab to it, to see what it does.</span>
          )}
        </p>
      </div>
    </div>
  );
}

/**
 * A small composition for the home page: the core and five shipped tools. Assembles on view, runs
 * the same pulse, no captions. The figure links to /agent.
 */
export function AgentBlocksCompact({ className, href = "/agent" }: { className?: string; href?: string }) {
  const tools = COMPACT_IDS.map((id) => SHIPPED.find((t) => t.id === id)!);
  const s = useAgentLoop(tools.length, false);
  return (
    <div ref={s.ref} className={`ab ${className ?? ""}`} data-built={s.built || undefined} data-paused={!s.live || undefined}>
      <Styles />
      <Link href={href} className="group block rounded-[var(--radius-card)]">
        <span className="sr-only">Meet the agent: it probes OAuth metadata, reads the official docs, tries setup logged out, audits every claim and drafts the paperwork.</span>
        <div className="ab-box mx-auto max-w-[560px]" aria-hidden>
          <Composition
            L={COMPACT}
            variant="compact"
            shipped={tools}
            planned={[]}
            active={s.active}
            live={s.live}
            pulse={s.pulse}
            pinned={null}
            interactive={false}
            idFor={(id) => id}
            onHold={() => {}}
            onPin={() => {}}
          />
        </div>
      </Link>
      <div className="mt-5 flex min-h-9 items-center justify-between gap-4">
        <Link href={href} className="text-[0.9375rem] font-medium text-ink underline decoration-line-2 underline-offset-4 hover:decoration-ink">
          See everything the agent does
        </Link>
        {s.mounted && !s.reduce && <PauseButton paused={s.paused} onToggle={() => s.setPaused((p) => !p)} label="agent" />}
      </div>
    </div>
  );
}
