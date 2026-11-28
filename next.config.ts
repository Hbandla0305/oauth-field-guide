import type { NextConfig } from "next";
import { LEGACY_HOSTS, SITE_URL } from "./src/lib/site";

// Defence in depth. Next's bootstrap needs inline scripts; dev mode also needs eval for HMR.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  // Profile pictures from the two sign-in providers, nothing broader.
  "img-src 'self' data: https://lh3.googleusercontent.com https://avatars.githubusercontent.com",
  "font-src 'self'",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  devIndicators: false,
  // Keep the in-browser page cache short so a guide saved moments ago shows up in the home list.
  experimental: { staleTimes: { dynamic: 0, static: 30 } },
  // Old public hosts → the current one, path kept. Permanent, so search engines move rankings over.
  // API routes are left alone: Slack and some MCP clients don't follow redirects.
  async redirects() {
    return LEGACY_HOSTS.map((value) => ({
      source: "/:path((?!api(?:/|$)).*)",
      has: [{ type: "host" as const, value }],
      destination: `${SITE_URL}/:path`,
      permanent: true,
    }));
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
        ],
      },
    ];
  },
};

export default nextConfig;
