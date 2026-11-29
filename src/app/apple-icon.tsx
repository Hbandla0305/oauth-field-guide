import { ImageResponse } from "next/og";
import { BRAND, MARK } from "@/lib/brand";

// Home-screen icon (iOS): the pilot core on warm paper. iOS adds its own rounded corners.
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  const c = BRAND.light;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: c.paper }}>
        <svg width="132" height="132" viewBox={MARK.viewBox}>
          <path d={MARK.wires} stroke={c.wire} strokeWidth="1.6" strokeLinecap="round" fill="none" />
          <rect {...MARK.you} fill={c.amber} />
          <rect {...MARK.core} fill={c.core} />
          <rect {...MARK.window} fill={c.window} />
          <rect {...MARK.toolLeft} fill={c.tool} />
          <rect {...MARK.toolRight} fill={c.tool} />
        </svg>
      </div>
    ),
    size,
  );
}
