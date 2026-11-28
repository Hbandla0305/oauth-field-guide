import type { Metadata } from "next";
import Link from "next/link";
import { Bricolage_Grotesque, Public_Sans } from "next/font/google";
import "./globals.css";
import { ShowTipsButton } from "@/components/page-tour";

const bricolage = Bricolage_Grotesque({ variable: "--font-bricolage", subsets: ["latin"] });
const publicSans = Public_Sans({ variable: "--font-public-sans", subsets: ["latin"] });

const REPO = "https://github.com/Hbandla0305/oauth-field-guide";

export const metadata: Metadata = {
  title: { default: "OAuth Pilot", template: "%s · OAuth Pilot" },
  description: "How long until your users can connect? Setup steps, review waits and blockers for getting your own OAuth app approved, with the evidence behind every claim.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${bricolage.variable} ${publicSans.variable} antialiased`}>
        <header className="border-b border-line bg-surface">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
            <Link href="/" className="font-display text-lg font-semibold tracking-tight">
              OAuth Pilot
            </Link>
            <nav aria-label="Main" className="flex gap-5 text-sm text-muted">
              <Link href="/use" className="hover:text-ink">
                Use in AI assistants &amp; Slack
              </Link>
              <Link href="/#how" className="hidden hover:text-ink sm:inline">
                How guides are made
              </Link>
            </nav>
          </div>
        </header>
        {children}
        <footer className="border-t border-line">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-sm text-muted sm:px-6">
            <p>
              Built by <a href="https://hrudvibandla.com" className="hover:text-ink">Hrudvi Bandla</a>. Guides are free and open source.
            </p>
            <nav aria-label="Project links" className="flex flex-wrap gap-x-5 gap-y-1">
              <a href={REPO} className="hover:text-ink">
                GitHub repo
              </a>
              <a href={`${REPO}#readme`} className="hover:text-ink">
                README
              </a>
              <a href={`${REPO}/blob/main/docs/VERIFICATION.md`} className="hover:text-ink">
                Verification log
              </a>
              <Link href="/#how" className="hover:text-ink">
                How guides are made
              </Link>
              <ShowTipsButton />
            </nav>
          </div>
        </footer>
      </body>
    </html>
  );
}
