import Link from "next/link";
import { SITE_NAME } from "@/lib/site";

// The app icon redrawn in the page's own tokens: a rail with one leg done (ok) and the flag still
// ahead, so it follows light and dark mode.
export function Mark({ className = "size-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect width="32" height="32" rx="7" fill="var(--c-ink)" />
      <path d="M6 20h20" stroke="var(--c-paper)" strokeOpacity="0.55" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="10" cy="20" r="3.5" fill="var(--c-ok)" />
      <circle cx="22" cy="20" r="3.5" fill="var(--c-paper)" />
      <path d="M22 9v7" stroke="var(--c-accent)" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

export function Wordmark({ onClick, size = "text-[1.1875rem]" }: { onClick?: () => void; size?: string }) {
  return (
    <Link href="/" onClick={onClick} className={`inline-flex shrink-0 items-center gap-2.5 whitespace-nowrap font-medium tracking-[-0.01em] ${size}`}>
      <Mark />
      {SITE_NAME}
    </Link>
  );
}
