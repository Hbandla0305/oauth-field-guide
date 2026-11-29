import { ImageResponse } from "next/og";
import { LIBRARY } from "@/lib/guides";
import { OG } from "@/lib/seo";
import { SITE_NAME } from "@/lib/site";
import { BRAND, MARK } from "@/lib/brand";

// Default share image for the home page and any page without its own. Bundled font only.
export const alt = `${SITE_NAME}: OAuth approval times for every provider`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: OG.paper, color: OG.ink, padding: "72px 80px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18, fontSize: 34, fontWeight: 500 }}>
          <svg width="52" height="52" viewBox={MARK.viewBox}>
            <path d={MARK.wires} stroke={BRAND.light.wire} strokeWidth="1.6" strokeLinecap="round" fill="none" />
            <rect {...MARK.you} fill={BRAND.light.amber} />
            <rect {...MARK.core} fill={BRAND.light.core} />
            <rect {...MARK.window} fill={BRAND.light.window} />
            <rect {...MARK.toolLeft} fill={BRAND.light.tool} />
            <rect {...MARK.toolRight} fill={BRAND.light.tool} />
          </svg>
          {SITE_NAME}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ fontSize: 92, fontWeight: 500, letterSpacing: "-0.03em", lineHeight: 1.02 }}>How long until any user can connect?</div>
          <div style={{ fontSize: 32, color: OG.muted }}>{`Steps, review waits and fixes for ${LIBRARY.length} OAuth providers.`}</div>
        </div>
        <div style={{ display: "flex", borderTop: `2px solid ${OG.line}`, paddingTop: 28, fontSize: 28, color: OG.muted }}>Works in dev in minutes. Any user can connect after review.</div>
      </div>
    ),
    size,
  );
}
