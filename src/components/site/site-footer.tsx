import Link from "next/link";
import { ShowTipsButton } from "@/components/page-tour";
import { ModeSwitch } from "@/components/ui/mode-switch";
import { LIBRARY } from "@/lib/guides";
import { popularity } from "@/lib/popular";
import { CURRENT_VERSION } from "@/lib/releases";
import { CONTACT, PRODUCT, REPO, type NavItem } from "./nav";
import { Wordmark } from "./wordmark";

// The eight guides people look for most (lib/popular.ts), as real links.
const POPULAR_GUIDES: NavItem[] = [...LIBRARY]
  .sort((a, b) => popularity(a.app.slug) - popularity(b.app.slug))
  .slice(0, 8)
  .map((g) => ({ href: `/guides/${g.app.slug}`, label: g.app.name, description: "" }));

const RESOURCES: NavItem[] = [
  { href: `${REPO}/blob/main/docs/VERIFICATION.md`, label: "How guides are checked", description: "", external: true },
  { href: REPO, label: "Source on GitHub", description: "", external: true },
  { href: "/releases", label: "Release notes", description: "" },
  { href: "/use#slack", label: "Use in Slack", description: "" },
  { href: "/use#claude-code", label: "MCP server", description: "" },
];

const COMPANY: NavItem[] = [
  { href: "/privacy", label: "Privacy", description: "" },
  { href: "/terms", label: "Terms", description: "" },
  { href: `mailto:${CONTACT}`, label: "Contact", description: "", external: true },
];

const SOURCES = LIBRARY.reduce((n, g) => n + g.sources.length, 0);

function Column({ title, items, extra }: { title: string; items: NavItem[]; extra?: React.ReactNode }) {
  return (
    <nav aria-label={title} className="flex min-w-0 flex-col gap-3">
      <h2 className="text-sm font-medium tracking-normal text-ink">{title}</h2>
      <ul className="flex flex-col gap-2 text-[0.9375rem] text-muted">
        {items.map((item) => (
          <li key={item.href}>
            {item.external ? (
              <a href={item.href} className="inline-flex min-h-6 items-center transition-colors duration-150 hover:text-ink">
                {item.label}
              </a>
            ) : (
              <Link href={item.href} className="inline-flex min-h-6 items-center transition-colors duration-150 hover:text-ink">
                {item.label}
              </Link>
            )}
          </li>
        ))}
        {extra && <li>{extra}</li>}
      </ul>
    </nav>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-surface">
      <div className="mx-auto grid max-w-[1360px] gap-12 px-5 pt-16 pb-10 sm:px-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
        <div className="flex flex-col items-start gap-5">
          <Wordmark size="text-[1.375rem]" />
          <p className="max-w-[38ch] text-ink-2">How long until any user can connect to your app, for {LIBRARY.length} OAuth providers, with the evidence behind every claim.</p>
          <p className="measured text-sm text-muted">
            {LIBRARY.length} guides · {SOURCES.toLocaleString("en-US")} official sources cited
          </p>
          <div className="mt-2">
            <ModeSwitch />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-4">
          <Column title="Product" items={PRODUCT} />
          <Column title="Popular guides" items={POPULAR_GUIDES} extra={<Link href="/guides" className="inline-flex min-h-6 items-center text-ink underline decoration-line-2 underline-offset-4 hover:text-person">All {LIBRARY.length} guides</Link>} />
          <Column title="Resources" items={RESOURCES} extra={<ShowTipsButton />} />
          <Column title="Company & legal" items={COMPANY} />
        </div>
      </div>
      <div className="border-t border-line">
        <div className="mx-auto flex max-w-[1360px] flex-col gap-2 px-5 py-6 text-sm text-muted sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-8">
          <p>
            © 2026 OAuth Pilot ·{" "}
            <Link href="/releases" className="measured underline decoration-line-2 underline-offset-4 hover:text-person" aria-label={`Version ${CURRENT_VERSION}, release notes`}>
              v{CURRENT_VERSION}
            </Link>
          </p>
          <p>Guides are free and open source.</p>
          <p>
            Built by{" "}
            <a href="https://hrudvibandla.com" className="underline decoration-line-2 underline-offset-4 hover:text-person">
              Hrudvi Bandla
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}
