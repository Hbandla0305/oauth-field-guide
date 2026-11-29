import { Roboto } from "next/font/google";
import type { ReactNode } from "react";
import { TextShimmer } from "@/components/ui/text-shimmer";
import { GitHubMark, GoogleG } from "./marks";

// Google's button face is Google Sans Medium 14/20. Google Sans isn't on Google Fonts for the web, so
// the button falls back to Roboto Medium, the face Google's own web button and earlier guidelines
// use. Self-hosted by next/font, so no request leaves the site.
const roboto = Roboto({ subsets: ["latin"], weight: ["500"], variable: "--font-gsi", display: "swap" });

/*
  Third-party sign-in buttons, built to each brand's rules.

  Google, "Sign in with Google" branding guidelines
  (https://developers.google.com/identity/branding-guidelines):
  - Light: fill #FFFFFF, 1px inside stroke #747775, text #1F1F1F.
  - Dark: fill #131314, 1px inside stroke #8E918F, text #E3E3E3.
  - Standard full-colour G, never monochrome, never resized relative to the button or recoloured.
  - Web padding: 12px before the logo, 10px between logo and text, 12px after the text (minimums;
    full-width buttons centre the pair). Font Google Sans Medium 14/20.
  - Text: "Sign in with Google", "Sign up with Google" or "Continue with Google" only.
  - At least as prominent as any other third-party option, so all provider buttons share one size.
  - States follow Material: hover and press lay an 8% / 12% wash of the text colour over the fill.

  GitHub, logo guidelines (https://brand.github.com/foundations/logo):
  - Invertocat in black or white only, highest contrast, no shadows, gradients or distortion,
    and "GitHub" with a capital G and H. It sits on the same neutral chrome as Google's button.

  Dark mode follows the site: data-mode="dark", or the system setting when no mode is chosen.
*/
const CSS = `
.auth-provider{--pb-fill:#FFFFFF;--pb-stroke:#747775;--pb-text:#1F1F1F;--pb-mark:#000000;position:relative;display:flex;width:100%;min-height:46px;align-items:center;justify-content:center;gap:10px;padding:0 12px;border:1px solid var(--pb-stroke);border-radius:var(--radius-pill);background:var(--pb-fill);color:var(--pb-text);cursor:pointer;isolation:isolate;transition:transform 120ms var(--ease-out-expo)}
.auth-provider::after{content:"";position:absolute;inset:0;border-radius:inherit;background:var(--pb-text);opacity:0;z-index:-1;transition:opacity 160ms var(--ease-out-expo);pointer-events:none}
.auth-provider:hover:not(:disabled)::after{opacity:.08}
.auth-provider:active:not(:disabled)::after{opacity:.12}
.auth-provider:active:not(:disabled){transform:scale(.99)}
.auth-provider:disabled{cursor:not-allowed}
.auth-provider:disabled:not([aria-busy="true"]){opacity:.55}
.auth-provider[data-brand="google"]{font-family:"Google Sans",var(--font-gsi),Roboto,ui-sans-serif,system-ui,sans-serif;font-weight:500;font-size:14px;line-height:20px;letter-spacing:.25px}
.auth-provider[data-brand="github"]{font-weight:500;font-size:0.9375rem}
.auth-provider .auth-mark-github{color:var(--pb-mark)}
[data-mode="dark"] .auth-provider{--pb-fill:#131314;--pb-stroke:#8E918F;--pb-text:#E3E3E3;--pb-mark:#FFFFFF}
@media (prefers-color-scheme: dark){:root:not([data-mode]) .auth-provider{--pb-fill:#131314;--pb-stroke:#8E918F;--pb-text:#E3E3E3;--pb-mark:#FFFFFF}}
`;

export type Brand = "google" | "github";

const MARK: Record<Brand, ReactNode> = {
  google: <GoogleG size={20} />,
  github: (
    <span className="auth-mark-github">
      <GitHubMark size={20} />
    </span>
  ),
};

const NAME: Record<Brand, string> = { google: "Google", github: "GitHub" };

export function ProviderButtonStyles() {
  return <style href="auth-provider-button" precedence="default">{CSS}</style>;
}

export function ProviderButton({ brand, label, busy, disabled, onClick }: { brand: Brand; label: string; busy: boolean; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      data-brand={brand}
      onClick={onClick}
      disabled={disabled}
      aria-busy={busy || undefined}
      className={`auth-provider ${brand === "google" ? roboto.variable : ""}`}
    >
      {MARK[brand]}
      {/* Fixed-width slot so the label swap never moves the mark. */}
      <span className="grid">
        <span className={`col-start-1 row-start-1 ${busy ? "invisible" : ""}`}>{label}</span>
        {busy && (
          <span className="col-start-1 row-start-1" aria-live="polite">
            <TextShimmer>{`Opening ${NAME[brand]}…`}</TextShimmer>
          </span>
        )}
      </span>
    </button>
  );
}
