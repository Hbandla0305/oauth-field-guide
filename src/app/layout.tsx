import type { Metadata } from "next";
import { Atkinson_Hyperlegible_Mono, Host_Grotesk } from "next/font/google";
import "./globals.css";
import { SiteFooter } from "@/components/site/site-footer";
import { SiteHeader } from "@/components/site/site-header";
import { CommandPalette } from "@/components/ui/command-palette";
import { MODE_SCRIPT } from "@/components/ui/mode-switch";
import { REVEAL_SCRIPT } from "@/components/ui/reveal-script";
import { SIGNUP_CREDITS } from "@/lib/credits";
import { LIBRARY, summarise } from "@/lib/guides";
import { SITE_NAME, SITE_URL } from "@/lib/site";

const host = Host_Grotesk({ variable: "--font-host", subsets: ["latin"], weight: ["400", "500"] });
// No fallback metrics exist for this face; it is only used for short measured values.
const mono = Atkinson_Hyperlegible_Mono({ variable: "--font-atkinson-mono", subsets: ["latin"], weight: ["400", "500"], adjustFontFallback: false });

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
        <SiteHeader signupLabel={`Get ${SIGNUP_CREDITS} free credits`} />
        <div id="main">{children}</div>
        <SiteFooter />
        <CommandPalette guides={PALETTE} />
      </body>
    </html>
  );
}
