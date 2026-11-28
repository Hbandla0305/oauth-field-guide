// One log-scale rail for both waits: cool for "works for you", ink for "any user can connect",
// a thin line for the gap between them. 15 minutes to 6 months.
const MIN = 0.25;
const MAX = 24 * 182;
const TICKS: [number, string][] = [
  [0.25, "15m"],
  [1, "1h"],
  [24, "1d"],
  [168, "1w"],
  [720, "1mo"],
  [24 * 182, "6mo"],
];

// Rounded so server and browser render identical styles.
const pos = (h: number) => Math.round(Math.max(0, Math.min(100, (Math.log(Math.max(h, MIN) / MIN) / Math.log(MAX / MIN)) * 100)) * 10) / 10;

function Segment({ from, to, className }: { from: number; to: number; className: string }) {
  return (
    <span
      className={`absolute inset-y-0 left-0 w-full origin-left transition-transform duration-500 ease-[var(--ease-out-expo)] ${className}`}
      style={{ transform: `translateX(${from}%) scaleX(${Math.max(1.4, to - from) / 100})` }}
    />
  );
}

export function WaitRail({ dev, prod, label }: { dev: { min: number; max: number }; prod: { min: number; max: number }; label: string }) {
  const dl = pos(dev.min);
  const dr = pos(dev.max);
  const pl = pos(prod.min);
  return (
    <figure className="m-0" aria-label={label}>
      <div className="relative h-3 overflow-hidden rounded-[4px] bg-faint" aria-hidden>
        <Segment from={dl} to={dr} className="bg-cool" />
        <span className="absolute top-[5px] left-0 h-0.5 w-full origin-left bg-line-2" style={{ transform: `translateX(${dr}%) scaleX(${Math.max(0, pl - dr) / 100})` }} />
        <Segment from={pl} to={pos(prod.max)} className="bg-ink" />
      </div>
      <div className="relative mt-2 h-5" aria-hidden>
        {TICKS.map(([h, t], i) => (
          <span key={t} className="measured absolute text-xs text-muted" style={{ left: `${pos(h)}%`, transform: `translateX(${i === 0 ? "0" : i === TICKS.length - 1 ? "-100%" : "-50%"})` }}>
            {t}
          </span>
        ))}
      </div>
    </figure>
  );
}
