// One logged-out GET with redirects NOT followed, for check_redirect_uri. Same rules as
// src/lib/agent/probes.ts (https on 443, no IP literals, no credentials, every resolved address
// must be public, checked inside the connection's own lookup), but it stops at each hop so the
// tool decides whether to go on: it never follows into a login page or to the user's redirect URI.
// probes.ts only exports safeGet, which follows redirects itself.
import { lookup as dnsLookup } from "node:dns";
import { isIP } from "node:net";
import { Agent, fetch as pinnedFetch } from "undici";
import { isPublicAddress } from "@/lib/agent/probes";

export type ProbeHop = { status: number; location: string | null; body: string };
export type Prober = (url: string, signal: AbortSignal) => Promise<ProbeHop>;

const TIMEOUT_MS = 6_000;
const MAX_BYTES = 120_000;

const dispatcher = new Agent({
  connect: {
    lookup: (hostname, options, callback) => {
      dnsLookup(hostname, { ...options, all: true }, (err, addresses) => {
        if (err) return callback(err, "", 4);
        const list = addresses as unknown as { address: string; family: number }[];
        if (!list.length || list.some((a) => !isPublicAddress(a.address))) {
          return callback(Object.assign(new Error("Refusing to connect to a non-public address"), { code: "ENOTPUBLIC" }), "", 4);
        }
        if ((options as { all?: boolean }).all) return (callback as unknown as (e: null, a: typeof list) => void)(null, list);
        callback(null, list[0].address, list[0].family);
      });
    },
  },
});

export const probeOnce: Prober = async (raw, signal) => {
  const url = new URL(raw);
  if (url.protocol !== "https:") throw new Error("only https is allowed");
  if (url.port && url.port !== "443") throw new Error("only port 443 is allowed");
  if (url.username || url.password) throw new Error("credentials in URL");
  if (isIP(url.hostname.replace(/^\[|\]$/g, ""))) throw new Error("IP literals are not allowed");
  const res = await pinnedFetch(url, {
    dispatcher,
    method: "GET",
    redirect: "manual",
    signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]),
    headers: { "user-agent": "OAuthPilot/1.0 (+redirect check)", accept: "text/html,application/json;q=0.9,*/*;q=0.5" },
  });
  let body = "";
  const reader = res.body?.getReader();
  if (reader) {
    const decoder = new TextDecoder();
    let bytes = 0;
    while (bytes < MAX_BYTES) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      body += decoder.decode(value, { stream: true });
    }
    await reader.cancel().catch(() => {});
  }
  return { status: res.status, location: res.headers.get("location"), body };
};
