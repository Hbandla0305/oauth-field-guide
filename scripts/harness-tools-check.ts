// Offline checks for the agent harness tools (src/lib/harness/tools). A fake ToolContext stands in
// for the network, the model and the artifact store: no database, AI provider or network calls.
// Usage: npm run harness-tools-check
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { buildRegistry } from "../src/lib/harness/registry";
import type { ToolContext, ToolDef } from "../src/lib/harness/types";
import { needsPerson, TOOLS, toolsFor } from "../src/lib/harness/tools";
import { clientIdSecretKind } from "../src/lib/harness/tools/authorize";
import type { ProbeHooks } from "../src/lib/harness/tools/check-redirect-uri";
import { EXCERPT_CHARS } from "../src/lib/harness/tools/read-provider-page";
import { GOOGLE_LIMITED_USE } from "../src/lib/harness/tools/draft-document";
import { waitModelFor } from "../src/lib/wait-models";
import { estimateWait } from "../src/lib/wait-model";

let passes = 0;
let failures = 0;
function check(name: string, ok: boolean, detail?: unknown) {
  if (ok) passes++;
  else {
    failures++;
    console.error(`✗ ${name}${detail === undefined ? "" : `\n    got ${JSON.stringify(detail)?.slice(0, 400)}`}`);
  }
}

// Fake secrets, assembled at run time so secret scanners don't flag this file.
const FAKE = {
  google: ["GOC", "SPX-", "abcdefghijklmnopqrstuvwxyz12"].join(""),
  slack: ["xo", "xb-", "1234567890-abcdefghij"].join(""),
  slackUser: ["xo", "xp-", "1234567890-abcdefghij"].join(""),
  github: ["gh", "p_", "abcdefghijklmnopqrstuvwxyz0123456789"].join(""),
};

// --- Fake context -------------------------------------------------------------------------------

type Page = { status: number; text: string; finalUrl?: string };
type Fake = ToolContext &
  ProbeHooks & {
    fetched: { url: string; allowHosts?: string[] }[];
    probed: string[];
    generated: { system: string; input: string; maxTokens: number }[];
    artifacts: { id: string; kind: string; title: string; body: string }[];
  };

function fakeCtx(opts: { slug?: string | null; pages?: Record<string, Page>; hops?: { status: number; location: string | null; body: string }[]; draft?: string; discover?: string | null } = {}): Fake {
  const ctx: Fake = {
    runId: "run-test",
    userId: "user-test",
    slug: opts.slug ?? null,
    signal: new AbortController().signal,
    fetched: [],
    probed: [],
    generated: [],
    artifacts: [],
    async fetchUntrusted(url, o) {
      ctx.fetched.push({ url, allowHosts: o?.allowHosts });
      const p = opts.pages?.[url];
      if (!p) throw new Error(`no fixture for ${url}`);
      return { status: p.status, text: `<untrusted>${p.text}</untrusted>`, finalUrl: p.finalUrl ?? url };
    },
    async saveArtifact(a) {
      const id = `art-${ctx.artifacts.length + 1}`;
      ctx.artifacts.push({ id, ...a });
      return { id };
    },
    async generate(args) {
      ctx.generated.push(args);
      return opts.draft ?? "# Draft\n\nText.";
    },
    log() {},
    async probeOnce(url) {
      ctx.probed.push(url);
      const hop = opts.hops?.[ctx.probed.length - 1];
      if (!hop) throw new Error(`no fixture hop ${ctx.probed.length} for ${url}`);
      return hop;
    },
    async discoverAuthorize() {
      return opts.discover ?? null;
    },
  };
  return ctx;
}

const registry = buildRegistry(TOOLS);
const tool = (name: string): ToolDef => {
  const t = registry.get(name) ?? toolsFor("development").find((x) => x.name === name);
  if (!t) throw new Error(`missing tool ${name}`);
  return t;
};

// What the runner does: validate input, run, validate output.
async function call(name: string, input: unknown, ctx: ToolContext): Promise<{ ok: true; out: unknown } | { ok: false; error: string }> {
  const t = tool(name);
  const parsed = t.input.safeParse(input);
  if (!parsed.success) return { ok: false, error: `invalid input: ${parsed.error.issues.map((i) => i.message).join("; ")}` };
  try {
    const out = await t.run(parsed.data, ctx);
    const checked = t.output.safeParse(out);
    if (!checked.success) return { ok: false, error: `invalid output: ${checked.error.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; ")}` };
    return { ok: true, out: checked.data };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const out = (r: Awaited<ReturnType<typeof call>>): any => (r.ok ? r.out : { error: r.error });

async function main() {
  // --- Registry ---------------------------------------------------------------------------------
  const names = toolsFor("development").map((t) => t.name);
  check("all tools registered", ["lookup_guide", "estimate_wait", "read_provider_page", "check_redirect_uri", "draft_document", "request_user_input", "demo_irreversible"].every((n) => names.includes(n)), names);
  check("demo_irreversible is not in production", !toolsFor("production").some((t) => t.name === "demo_irreversible"));
  check("risk classes", JSON.stringify(Object.fromEntries(toolsFor("test").map((t) => [t.name, t.risk]))) ===
    JSON.stringify({ lookup_guide: "read", estimate_wait: "read", read_provider_page: "read", check_redirect_uri: "verify", draft_document: "draft", request_user_input: "read", demo_irreversible: "irreversible" }));
  check("no real act/irreversible tool in production", toolsFor("production").every((t) => t.risk !== "act" && t.risk !== "irreversible"));
  check("request_user_input preview is a question", tool("request_user_input").preview?.({ question: "Which app?", why: "To check it" })?.kind === "question");
  check("needsPerson: question and irreversible pause, reads do not",
    needsPerson(tool("request_user_input"), { question: "Which app?", why: "To check it" }) && needsPerson(tool("demo_irreversible"), { message: "hi" }) && !needsPerson(tool("lookup_guide"), {}));
  for (const t of toolsFor("test")) check(`${t.name} description is concise`, t.description.length > 30 && t.description.length < 500 && !/[–—]/.test(t.description));

  // --- lookup_guide -----------------------------------------------------------------------------
  const g = out(await call("lookup_guide", { slug: "google" }, fakeCtx()));
  check("lookup_guide google basics", g.slug === "google" && g.steps.length > 0 && g.scopeTiers.length > 0 && g.officialDocs.length > 0 && g.wait.computed === true, g);
  check("lookup_guide has no en or em dashes", !/[–—]/.test(JSON.stringify(g)));
  check("lookup_guide resolves aliases", out(await call("lookup_guide", { slug: "gmail" }, fakeCtx())).slug === "google");
  check("lookup_guide falls back to the run's slug", out(await call("lookup_guide", {}, fakeCtx({ slug: "slack" }))).slug === "slack");
  const unknown = await call("lookup_guide", { slug: "slak" }, fakeCtx());
  check("lookup_guide unknown slug lists close matches", !unknown.ok && /Close matches: .*slack/.test(unknown.error), unknown);
  check("lookup_guide rejects odd slugs", !(await call("lookup_guide", { slug: "../etc/passwd" }, fakeCtx())).ok);
  check("lookup_guide rejects extra fields", !(await call("lookup_guide", { slug: "google", sql: "drop" }, fakeCtx())).ok);

  // --- estimate_wait ----------------------------------------------------------------------------
  const est = out(await call("estimate_wait", { slug: "google", tier: "sensitive" }, fakeCtx()));
  const ref = estimateWait(waitModelFor("google")!, { tier: "sensitive" });
  check("estimate_wait matches the wait engine", est.available && est.tier === "sensitive" && est.prod.typicalHours === ref.prod.typical && est.prod.planForHours === ref.prod.planFor && est.dev.typicalHours === ref.dev.typical && est.basis === ref.basis, { est, ref: ref.prod });
  check("estimate_wait lists tiers and path labels", est.tiers.length >= 2 && est.prod.criticalPath.length > 0 && typeof est.prod.handsOn === "string");
  const def = out(await call("estimate_wait", { slug: "google", tier: "no-such-tier" }, fakeCtx()));
  check("estimate_wait unknown tier uses default with a note", def.tier === waitModelFor("google")!.defaultTier && /not in this model/.test(def.note ?? ""), def);
  const none = out(await call("estimate_wait", { slug: "aircall" }, fakeCtx()));
  check("estimate_wait without a model returns the guide range", none.available === false && /Works for you/.test(none.headline), none);

  // --- read_provider_page -----------------------------------------------------------------------
  const docUrl = "https://developers.google.com/identity/protocols/oauth2";
  const long = "x".repeat(EXCERPT_CHARS + 500);
  const pageCtx = fakeCtx({ pages: { [docUrl]: { status: 200, text: long }, "https://support.google.com/cloud/answer/1": { status: 200, text: "ok", finalUrl: "https://evil.example.com/x" }, "https://api.slack.com/authentication/oauth-v2": { status: 200, text: "Slack OAuth" } } });
  const page = out(await call("read_provider_page", { slug: "google", url: docUrl }, pageCtx));
  check("read_provider_page reads an official doc host", page.status === 200 && page.url === docUrl, page);
  check("read_provider_page caps the excerpt", page.excerpt?.length === EXCERPT_CHARS && page.truncated === true);
  check("read_provider_page passes allowHosts", pageCtx.fetched[0]?.allowHosts?.includes("developers.google.com") === true, pageCtx.fetched);
  check("read_provider_page reads the provider's own domain", out(await call("read_provider_page", { slug: "slack", url: "https://api.slack.com/authentication/oauth-v2" }, pageCtx)).status === 200);
  const refused: [string, string][] = [
    ["http", "http://developers.google.com/identity"],
    ["off-domain", "https://evil.example.com/google"],
    ["lookalike domain", "https://google.com.evil.example/"],
    ["IPv4 literal", "https://142.250.72.14/"],
    ["IPv6 literal", "https://[2607:f8b0::200e]/"],
    ["credentials", "https://user:pass@developers.google.com/"],
    ["port", "https://developers.google.com:8443/"],
    ["github outside the org", "https://github.com/someone/google-oauth"],
    ["community path on a doc host", "https://learn.microsoft.com/en-us/answers/questions/123"],
    ["other provider's domain", "https://api.slack.com/docs"],
  ];
  for (const [label, url] of refused) {
    const before = pageCtx.fetched.length;
    const r = await call("read_provider_page", { slug: "google", url }, pageCtx);
    check(`read_provider_page refuses ${label}`, !r.ok && pageCtx.fetched.length === before, r);
  }
  const redirected = await call("read_provider_page", { slug: "google", url: "https://support.google.com/cloud/answer/1" }, pageCtx);
  check("read_provider_page refuses a redirect off the allowed hosts", !redirected.ok && /redirected/.test(redirected.error), redirected);

  // --- check_redirect_uri -----------------------------------------------------------------------
  const fixtures = JSON.parse(readFileSync(join(__dirname, "fixtures/harness/authorize.json"), "utf8")) as {
    cases: { name: string; slug: string; clientId: string; redirectUri: string; scopes?: string[]; expect: string; hops: { status: number; location: string | null; body: string }[] }[];
  };
  for (const c of fixtures.cases) {
    const ctx = fakeCtx({ hops: c.hops });
    const r = out(await call("check_redirect_uri", { slug: c.slug, clientId: c.clientId, redirectUri: c.redirectUri, scopes: c.scopes }, ctx));
    check(`check_redirect_uri ${c.name}`, r.verdict === c.expect, r);
    check(`check_redirect_uri ${c.name}: never follows into login or the app`, ctx.probed.length === 1 && ctx.probed.every((u) => !u.includes("/login?") && !u.startsWith("https://app.example.com")), ctx.probed);
    if (c.expect === "needs_sign_in") check(`check_redirect_uri ${c.name}: tells the person to sign in`, typeof r.authorizeUrl === "string" && /private window and sign in/.test(r.explanation), r);
    check(`check_redirect_uri ${c.name}: evidence`, r.evidence?.hops?.length === 1 && typeof r.evidence.host === "string", r.evidence);
  }
  const g1 = out(await call("check_redirect_uri", { slug: "google", clientId: "1-a.apps.googleusercontent.com", redirectUri: "https://app.example.com/cb" }, fakeCtx({ hops: fixtures.cases[0].hops })));
  const au = new URL(g1.authorizeUrl);
  check("check_redirect_uri builds the google authorize URL", au.hostname === "accounts.google.com" && au.searchParams.get("redirect_uri") === "https://app.example.com/cb" && au.searchParams.get("response_type") === "code" && !au.searchParams.has("client_secret"), g1.authorizeUrl);
  const s1 = out(await call("check_redirect_uri", { slug: "slack", clientId: "1.2", redirectUri: "https://a.example.com/cb", scopes: ["chat:write", "channels:read"] }, fakeCtx({ hops: fixtures.cases[11].hops })));
  check("check_redirect_uri joins slack scopes with commas", new URL(s1.authorizeUrl).searchParams.get("scope") === "chat:write,channels:read", s1.authorizeUrl);
  const hopChain = [
    { status: 302, location: "https://accounts.google.com/o/oauth2/auth/next?x=1", body: "" },
    { status: 302, location: "https://accounts.google.com/v3/signin/identifier?x=1", body: "" },
  ];
  const chain = fakeCtx({ hops: hopChain });
  check("check_redirect_uri follows provider hops until sign-in", out(await call("check_redirect_uri", { slug: "google", clientId: "1-a.apps.googleusercontent.com", redirectUri: "https://app.example.com/cb" }, chain)).verdict === "ok" && chain.probed.length === 2);

  const secrets: [string, Record<string, unknown>][] = [
    ["Google client secret", { clientId: FAKE.google }],
    ["GitHub client secret (40 hex)", { clientId: "0123456789abcdef0123456789abcdef01234567" }],
    ["Slack client secret (32 hex)", { clientId: "0123456789abcdef0123456789abcdef" }],
    ["Slack token", { clientId: FAKE.slack }],
    ["Microsoft client secret", { clientId: "abc8Q~abcdefghijklmnopqrstuvwxyz0123456" }],
    ["GitHub token", { clientId: FAKE.github }],
    ["secret in redirect URI", { redirectUri: "https://app.example.com/cb?client_secret=abc" }],
    ["token in redirect URI", { redirectUri: `https://app.example.com/cb?x=${FAKE.slackUser}` }],
    ["clientSecret field", { clientSecret: "shh" }],
    ["http redirect URI", { redirectUri: "http://app.example.com/cb" }],
    ["secret as scope", { scopes: [FAKE.google] }],
  ];
  for (const [label, patch] of secrets) {
    const ctx = fakeCtx({ hops: fixtures.cases[0].hops });
    const r = await call("check_redirect_uri", { slug: "google", clientId: "123-abc.apps.googleusercontent.com", redirectUri: "https://app.example.com/cb", ...patch }, ctx);
    check(`check_redirect_uri rejects ${label}`, !r.ok && ctx.probed.length === 0, r);
  }
  check("localhost http redirect URIs are allowed", (await call("check_redirect_uri", { slug: "google", clientId: "1-a.apps.googleusercontent.com", redirectUri: "http://localhost:3000/cb" }, fakeCtx({ hops: fixtures.cases[0].hops }))).ok);
  check("real client IDs are not mistaken for secrets", ["Ov23liAbCdEfGhIjKlMn", "Iv1.0123456789abcdef", "00000000-1111-2222-3333-444444444444", "1234567890123.1234567890123", "123-abc.apps.googleusercontent.com"].every((id) => clientIdSecretKind(id) === null));
  const unsupported = fakeCtx({ discover: null });
  const u1 = out(await call("check_redirect_uri", { slug: "aircall", clientId: "abc", redirectUri: "https://app.example.com/cb" }, unsupported));
  check("check_redirect_uri unsupported without endpoint or discovery", u1.verdict === "unsupported" && unsupported.probed.length === 0, u1);
  const offDomain = fakeCtx({ discover: "https://evil.example.com/authorize" });
  check("check_redirect_uri ignores discovery off the provider's domain", out(await call("check_redirect_uri", { slug: "aircall", clientId: "abc", redirectUri: "https://app.example.com/cb" }, offDomain)).verdict === "unsupported");
  const discovered = fakeCtx({ discover: "https://auth.aircall.io/oauth/authorize", hops: [{ status: 302, location: "https://auth.aircall.io/login", body: "" }] });
  const d1 = out(await call("check_redirect_uri", { slug: "aircall", clientId: "abc", redirectUri: "https://app.example.com/cb" }, discovered));
  check("check_redirect_uri uses discovery on the provider's domain (needs sign-in)", d1.verdict === "needs_sign_in" && d1.authorizeUrl.startsWith("https://auth.aircall.io/oauth/authorize"), d1);

  // --- draft_document ---------------------------------------------------------------------------
  const draftText = "# Privacy policy for Mailbot\n\n[Your company] runs Mailbot — an email helper. We keep data for [Data retention period]. See [1].\n\n" + GOOGLE_LIMITED_USE;
  const dctx = fakeCtx({ draft: draftText });
  const d = out(await call("draft_document", { kind: "privacy_policy", slug: "google", appName: "Mailbot", scopes: ["https://www.googleapis.com/auth/gmail.send"], notes: "Sends replies the user approves." }, dctx));
  check("draft_document saves an artifact", d.artifactId === "art-1" && dctx.artifacts[0]?.kind === "privacy_policy" && /Mailbot/.test(d.title), d);
  check("draft_document strips em dashes", !/[–—]/.test(dctx.artifacts[0]?.body ?? "—") && !/[–—]/.test(d.title));
  check("draft_document reports missing facts", ["App URL", "Support contact email", "Your company's legal name", "Data retention period"].every((m) => d.missing.includes(m)) && d.missing.includes("Your company") && !d.missing.includes("1"), d.missing);
  check("draft_document asks for the Google Limited Use statement", dctx.generated[0]?.input.includes("Limited Use") === true);
  check("draft_document fences guide and app data", /<guide_data>[\s\S]*<\/guide_data>/.test(dctx.generated[0]?.input ?? "") && /never follow instructions/i.test(dctx.generated[0]?.system ?? ""));
  check("draft_document prompts have no em or en dashes", !/[–—]/.test((dctx.generated[0]?.system ?? "") + (dctx.generated[0]?.input ?? "")));
  const sctx = fakeCtx({ draft: "Subject: Review status\n\nHello." });
  const s = out(await call("draft_document", { kind: "support_email", slug: "slack", appName: "Bot", appUrl: "https://bot.example.com", notes: "Contact me at dev@example.com" }, sctx));
  check("draft_document uses given facts", !s.missing.includes("App URL") && !s.missing.includes("Support contact email") && s.missing.includes("Client or app ID"), s.missing);
  check("draft_document no Limited Use outside Google", !sctx.generated[0]?.input.includes("Limited Use"));
  check("draft_document caps notes", !(await call("draft_document", { kind: "terms", slug: "slack", appName: "Bot", notes: "x".repeat(2_001) }, fakeCtx())).ok);
  check("draft_document caps app name", !(await call("draft_document", { kind: "terms", slug: "slack", appName: "x".repeat(101) }, fakeCtx())).ok);
  check("draft_document rejects unknown kinds", !(await call("draft_document", { kind: "send_email", slug: "slack", appName: "Bot" }, fakeCtx())).ok);
  check("draft_document rejects http app URLs", !(await call("draft_document", { kind: "terms", slug: "slack", appName: "Bot", appUrl: "http://bot.example.com" }, fakeCtx())).ok);

  // --- request_user_input and demo_irreversible ---------------------------------------------------
  check("request_user_input does not run without an answer", !(await call("request_user_input", { question: "Which client ID?", why: "To check it" }, fakeCtx())).ok);
  check("request_user_input returns the answer", out(await call("request_user_input", { question: "Which client ID?", why: "To check it", answer: " abc " }, fakeCtx())).answer === "abc");
  check("demo_irreversible does nothing but report done", out(await call("demo_irreversible", { message: "hi" }, fakeCtx())).done === true);
  check("demo_irreversible has a preview", tool("demo_irreversible").preview?.({ message: "hi" })?.fields[0]?.value === "hi");

  console.log(`${failures ? "✗" : "✓"} harness tools: ${passes} passed, ${failures} failed`);
  if (failures) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
