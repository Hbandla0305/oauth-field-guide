import { ImageResponse } from "next/og";
import { notFound } from "next/navigation";
import { LIBRARY, resolveSlug } from "@/lib/guides";
import { getGeneratedGuide } from "@/lib/db";
import { formatRange } from "@/lib/format";
import { OG, shortName } from "@/lib/seo";
import { SITE_NAME } from "@/lib/site";
import { BRAND, MARK } from "@/lib/brand";

// Console look: warm paper, ink, the any-user wait as the reading. Uses next/og's bundled font,
// so nothing is fetched at runtime.
export const alt = "OAuth setup time for this provider";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const revalidate = 86400;
export const dynamicParams = true;

export function generateStaticParams() {
  return LIBRARY.map((g) => ({ slug: g.app.slug }));
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const key = resolveSlug((await params).slug);
  const guide = LIBRARY.find((g) => g.app.slug === key) ?? (await getGeneratedGuide(key));
  if (!guide) notFound();

  const name = shortName(guide.app.name);
  const wait = formatRange(guide.verdict.timeToProd.range);
  const dev = formatRange(guide.verdict.timeToDev.range);

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: OG.paper, color: OG.ink, padding: "72px 80px" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ fontSize: 30, color: OG.muted }}>OAuth app setup</div>
          <div style={{ fontSize: name.length > 18 ? 76 : 96, fontWeight: 500, letterSpacing: "-0.03em", lineHeight: 1.02 }}>{name}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 8, borderTop: `2px solid ${OG.line}`, paddingTop: 36 }}>
          <div style={{ fontSize: 30, color: OG.muted }}>{/^\d/.test(wait) ? "Any user can connect after" : "Any user can connect"}</div>
          <div style={{ fontSize: wait.length > 16 ? 84 : 112, fontWeight: 500, letterSpacing: "-0.03em", lineHeight: 1 }}>{wait}</div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginTop: 28, fontSize: 28, color: OG.muted }}>
            <div>{`Works in dev: ${dev}`}</div>
            <div style={{ display: "flex", alignItems: "center", gap: 12, color: OG.ink, fontWeight: 500 }}>
              <svg width="40" height="40" viewBox={MARK.viewBox}>
            <path d={MARK.wires} stroke={BRAND.light.wire} strokeWidth="1.6" strokeLinecap="round" fill="none" />
            <rect {...MARK.you} fill={BRAND.light.amber} />
            <rect {...MARK.core} fill={BRAND.light.core} />
            <rect {...MARK.window} fill={BRAND.light.window} />
            <rect {...MARK.toolLeft} fill={BRAND.light.tool} />
            <rect {...MARK.toolRight} fill={BRAND.light.tool} />
          </svg>
              {SITE_NAME}
            </div>
          </div>
        </div>
      </div>
    ),
    size,
  );
}
