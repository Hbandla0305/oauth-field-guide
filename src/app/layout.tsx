import type { Metadata } from "next";
import Link from "next/link";
import { Atkinson_Hyperlegible_Mono, Host_Grotesk } from "next/font/google";
import "./globals.css";
import { AccountMenu } from "@/components/account-menu";
import { ShowTipsButton } from "@/components/page-tour";
import { CommandPalette, PaletteTrigger } from "@/components/ui/command-palette";
import { MODE_SCRIPT, ModeSwitch } from "@/components/ui/mode-switch";
import { REVEAL_SCRIPT } from "@/components/ui/reveal-script";
import { LIBRARY, summarise } from "@/lib/guides";
import { SITE_NAME, SITE_URL } from "@/lib/site";

const host = Host_Grotesk({ variable: "--font-host", subsets: ["latin"], weight: ["400", "500"] });
// No fallback metrics exist for this face; it is only used for short measured values.
const mono = Atkinson_Hyperlegible_Mono({ variable: "--font-atkinson-mono", subsets: ["latin"], weight: ["400", "500"], adjustFontFallback: false });

const REPO = "https://github.com/Hbandla0305/oauth-field-guide";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: `${SITE_NAME}: OAuth approval times for 110+ providers`, template: `%s · ${SITE_NAME}` },
  description: "How long until your users can connect? Setup steps, review waits and blockers for getting your own OAuth app approved, with the evidence behind every claim.",
};

// One list for the palette, built once per deploy.
const PALETTE = LIBRARY.map(summarise);

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: MODE_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: REVEAL_SCRIPT }} />
      </head>
      <body className={`${host.variable} ${mono.variable} antialiased`}>
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2">
          Skip to content
        </a>
        <header className="border-b border-line">
          <div className="mx-auto flex max-w-[1360px] items-center justify-between gap-4 px-5 py-3 sm:gap-6 sm:px-8">
            <Link href="/" className="shrink-0 whitespace-nowrap text-[1.1875rem] font-medium tracking-[-0.01em]">
              {SITE_NAME}
            </Link>
            <nav aria-label="Main" className="flex min-w-0 items-center gap-4 text-[0.9375rem] text-muted sm:gap-6">
              <Link href="/#guides" className="hidden hover:text-ink md:inline">
                Guides
              </Link>
              <Link href="/use" className="hidden hover:text-ink md:inline">
                In your editor
              </Link>
              <PaletteTrigger />
              <AccountMenu />
            </nav>
          </div>
        </header>
        <div id="main">{children}</div>
        <footer className="border-t border-line">
          <div className="mx-auto flex max-w-[1360px] flex-col gap-6 px-5 py-10 sm:px-8">
            <p className="text-[1.375rem] font-medium tracking-[-0.01em]">{SITE_NAME}</p>
            <div className="flex flex-wrap items-center justify-between gap-6 text-[0.9375rem] text-muted">
              <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2">
                <Link href="/#guides" className="hover:text-ink">
                  Guides
                </Link>
                <Link href="/use" className="hover:text-ink">
                  In your editor
                </Link>
                <a href={REPO} className="hover:text-ink">
                  Source on GitHub
                </a>
                <a href={`${REPO}/blob/main/docs/VERIFICATION.md`} className="hover:text-ink">
                  How guides are checked
                </a>
                <Link href="/privacy" className="hover:text-ink">
                  Privacy
                </Link>
                <Link href="/terms" className="hover:text-ink">
                  Terms
                </Link>
                <ShowTipsButton />
              </nav>
              <div className="flex flex-wrap items-center gap-4">
                <ModeSwitch />
                <span>
                  Built by{" "}
                  <a href="https://hrudvibandla.com" className="underline decoration-line-2 underline-offset-4 hover:text-person">
                    Hrudvi Bandla
                  </a>
                </span>
              </div>
            </div>
          </div>
        </footer>
        <CommandPalette guides={PALETTE} />
      </body>
    </html>
  );
}
