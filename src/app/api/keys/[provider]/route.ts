import { NextRequest } from "next/server";
import { crossSiteRefusal } from "@/lib/request-guard";
import { deleteKey, getKey, isKeyProvider, setStatus, testKey } from "@/lib/key-vault";
import { attemptRefusal, json, keyOwner, keysResponse } from "../shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ provider: string }> };

// Test a saved key again: decrypt it here, call the provider, record the result.
export async function POST(req: NextRequest, { params }: Params) {
  const refused = crossSiteRefusal(req);
  if (refused) return refused;
  const { provider } = await params;
  if (!isKeyProvider(provider)) return json({ error: "Unknown provider." }, 404);
  const owner = await keyOwner();
  if ("response" in owner) return owner.response;
  try {
    const limited = await attemptRefusal(owner.userId);
    if (limited) return limited;
    const key = await getKey(owner.userId, provider);
    if (!key) return keysResponse(owner.userId, { result: { ok: false, message: "There's no readable key to test. Save it again." } }, 404);
    const result = await testKey(provider, key);
    // Only a refusal marks the key failed: a provider we couldn't reach says nothing about the key.
    if (result.ok || result.rejected) await setStatus(owner.userId, provider, result.ok ? "verified" : "failed", result.ok ? null : result.error);
    return keysResponse(owner.userId, { result: result.ok ? { ok: true, message: "Key verified" } : { ok: false, message: result.error } });
  } catch (e) {
    console.error("key test failed", e instanceof Error ? e.message : "unknown error");
    return json({ error: "The key couldn't be tested. Try again in a minute." }, 503);
  }
}

// Remove a saved key. A hard delete: the ciphertext is gone with the row.
export async function DELETE(req: NextRequest, { params }: Params) {
  const refused = crossSiteRefusal(req);
  if (refused) return refused;
  const { provider } = await params;
  if (!isKeyProvider(provider)) return json({ error: "Unknown provider." }, 404);
  const owner = await keyOwner();
  if ("response" in owner) return owner.response;
  try {
    await deleteKey(owner.userId, provider);
    return keysResponse(owner.userId, { result: { ok: true, message: "Key removed" } });
  } catch (e) {
    console.error("key delete failed", e instanceof Error ? e.message : "unknown error");
    return json({ error: "The key couldn't be removed. Try again in a minute." }, 503);
  }
}
