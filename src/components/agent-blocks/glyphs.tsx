import type { GlyphId } from "./data";

// One 16px line glyph per block, drawn in currentColor.
const PATHS: Record<GlyphId, React.ReactNode> = {
  identify: (
    <>
      <circle cx="8" cy="8" r="4.25" />
      <path d="M8 1.5v3M8 11.5v3M1.5 8h3M11.5 8h3" />
    </>
  ),
  probe: (
    <>
      <circle cx="4" cy="12" r="1.25" fill="currentColor" stroke="none" />
      <path d="M4 7.5a4.5 4.5 0 0 1 4.5 4.5M4 3.5a8.5 8.5 0 0 1 8.5 8.5" />
    </>
  ),
  docs: (
    <>
      <path d="M4 1.75h5.25L12.25 4.75v9.5H4z" />
      <path d="M6.5 8h3.5M6.5 10.75h3.5" />
    </>
  ),
  attempt: (
    <>
      <path d="M9.5 2.25h4v11.5h-4" />
      <path d="M2 8h7.5M7 5.5 9.5 8 7 10.5" />
    </>
  ),
  dig: (
    <>
      <circle cx="7" cy="7" r="4.25" />
      <path d="m10.25 10.25 3.5 3.5" />
    </>
  ),
  audit: (
    <>
      <rect x="1.75" y="1.75" width="12.5" height="12.5" rx="2" />
      <path d="m4.75 8.25 2.25 2.25 4.25-4.5" />
    </>
  ),
  draft: (
    <>
      <path d="m10.5 2.25 3.25 3.25-8 8H2.5v-3.25z" />
      <path d="m8.75 4 3.25 3.25" />
    </>
  ),
  key: (
    <>
      <circle cx="5" cy="8" r="3" />
      <path d="M8 8h6.25M11.75 8v2.5M14.25 8v2" />
    </>
  ),
  redirect: (
    <>
      <path d="M3 5.75h7.75a2.75 2.75 0 0 1 0 5.5H5" />
      <path d="M5.5 3.25 3 5.75l2.5 2.5" />
    </>
  ),
  outreach: (
    <>
      <rect x="1.75" y="3.5" width="12.5" height="9" rx="1.5" />
      <path d="m2.25 4.5 5.75 4.25 5.75-4.25" />
    </>
  ),
  monitor: <path d="M1.5 8.5h3l2-4.75 3 8.5 2-3.75h3" />,
  create: (
    <>
      <rect x="1.75" y="1.75" width="12.5" height="12.5" rx="2" />
      <path d="M8 5v6M5 8h6" />
    </>
  ),
  plugin: <path d="M5.5 4 2 8l3.5 4M10.5 4 14 8l-3.5 4" />,
  person: (
    <>
      <circle cx="8" cy="5.25" r="2.75" />
      <path d="M2.75 14a5.25 5.25 0 0 1 10.5 0" />
    </>
  ),
};

export function Glyph({ id, className }: { id: GlyphId; className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={className} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {PATHS[id]}
    </svg>
  );
}
