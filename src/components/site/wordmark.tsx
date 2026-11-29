import Link from "next/link";
import { SITE_NAME } from "@/lib/site";
import { PilotCore } from "./pilot-core";

// The pilot core mark (brand kit), in the page's own tokens so it follows light and dark mode.
export function Mark({ className = "size-6" }: { className?: string }) {
  return (
    <span className={`inline-flex ${className}`}>
      <PilotCore size="100%" />
    </span>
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
