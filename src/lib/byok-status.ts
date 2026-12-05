// When the user's own key is rejected mid-request (401 or 403), mark it failed so the account page
// asks for a new one and later requests stop trying it. Never logs or stores key material.
import type { ByokError } from "./ai";
import { setStatus } from "./key-vault";

export async function markRejectedKey(userId: string, err: ByokError): Promise<void> {
  if (err.status !== 401 && err.status !== 403) return;
  await setStatus(userId, err.provider, "failed", "The provider rejected this key. Save a new one.").catch((e) =>
    console.error("key status update failed", e instanceof Error ? e.message : "unknown error"),
  );
}
