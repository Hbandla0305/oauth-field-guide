import { NextRequest } from "next/server";
import { z } from "zod";
import { crossSiteRefusal } from "@/lib/request-guard";
import { KEY_PROVIDERS, cleanKey, hasKey, saveKey, testKey } from "@/lib/key-vault";
import { attemptRefusal, json, keyOwner, keysResponse } from "./shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// The signed-in user's saved keys: provider, last 4 characters, status. Never the key.
export async function GET() {
  const owner = await keyOwner();
  if ("response" in owner) return owner.response;
  try {
    return await keysResponse(owner.userId);
  } catch (e) {
    console.error("key list failed", e instanceof Error ? e.message : "unknown error");
    return json({ error: "Keys are unavailable right now." }, 503);
  }
}

const Body = z.object({ provider: z.enum(KEY_PROVIDERS), key: z.string().max(400) });

// Save a key: test it with the provider first. Only a verified key replaces a saved one. A rejected
// key is never stored. A key we couldn't test (provider unreachable) is stored as failed only when
// there is no key for that provider yet, so "Test again" can verify it later; otherwise the saved key
// is kept and the new one dropped.
export async function POST(req: NextRequest) {
  const refused = crossSiteRefusal(req);
  if (refused) return refused;
  const owner = await keyOwner();
  if ("response" in owner) return owner.response;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  const key = parsed.success ? cleanKey(parsed.data.key) : null;
  if (!parsed.success || !key) return json({ error: "That doesn't look like an API key. Paste the whole key." }, 400);
  const { provider } = parsed.data;
  try {
    const limited = await attemptRefusal(owner.userId);
    if (limited) return limited;
    const result = await testKey(provider, key);
    if (!result.ok && result.rejected) return keysResponse(owner.userId, { result: { ok: false, message: (await hasKey(owner.userId, provider)) ? `${result.error}. Your saved key is unchanged.` : result.error } }, 400);
    const stored = await saveKey(owner.userId, provider, key, result.ok ? "verified" : "failed", result.ok ? null : result.error);
    if (result.ok) return keysResponse(owner.userId, { result: { ok: true, message: "Key verified and saved" } });
    if (!stored) return keysResponse(owner.userId, { result: { ok: false, message: `Not saved: ${result.error}. Your saved key is unchanged.` } }, 502);
    return keysResponse(owner.userId, { result: { ok: false, message: `Saved, but not verified. ${result.error}.` } });
  } catch (e) {
    console.error("key save failed", e instanceof Error ? e.message : "unknown error");
    return json({ error: "The key couldn't be saved. Try again in a minute." }, 503);
  }
}
