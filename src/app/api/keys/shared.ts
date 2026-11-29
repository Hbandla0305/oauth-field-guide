// Shared by the /api/keys routes. Server only. Every response is no-store and none ever holds a key:
// only provider, last 4 characters and status (listKeys).
import { accountsLive, getSession } from "@/lib/auth";
import { signInPath } from "@/lib/credits";
import { KEY_ATTEMPTS_PER_HOUR, listKeys, takeKeyAttempt, vaultConfigured } from "@/lib/key-vault";

export const noStore = { "cache-control": "no-store" };

export function json(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: noStore });
}

// The signed-in user's id, or the response to send instead.
export async function keyOwner(): Promise<{ userId: string } | { response: Response }> {
  if (!accountsLive()) return { response: json({ error: "Accounts aren't switched on yet." }, 404) };
  const session = await getSession();
  if (!session) return { response: json({ error: "Sign in to manage your API keys.", signIn: signInPath("/account") }, 401) };
  if (!vaultConfigured()) return { response: json({ error: "Saving your own API key isn't available right now." }, 503) };
  return { userId: session.user.id };
}

// Each save or test calls the provider, so they share a per-user limit.
export async function attemptRefusal(userId: string): Promise<Response | null> {
  const allowed = await takeKeyAttempt(userId).catch((e) => {
    console.error("key attempt limit failed", e instanceof Error ? e.message : "unknown error");
    return null;
  });
  if (allowed === null) return json({ error: "Keys are unavailable right now. Try again in a minute." }, 503);
  if (!allowed) return json({ error: `You can save or test keys ${KEY_ATTEMPTS_PER_HOUR} times an hour. Try again later.` }, 429);
  return null;
}

export async function keysResponse(userId: string, extra: Record<string, unknown> = {}, status = 200): Promise<Response> {
  const keys = await listKeys(userId);
  return json({ keys, ...extra }, status);
}
