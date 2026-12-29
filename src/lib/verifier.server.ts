import { createHash, createHmac, timingSafeEqual } from "node:crypto";

// Only the digest of the client key is stored. The submitted key is a
// credential and must never be logged or persisted by the browser.
export function verifier(clientKey: string) {
  return "v2:" + createHash("sha256").update(Buffer.from(clientKey, "hex")).digest("hex");
}
export function verifyKey(clientKey: string, stored: string) {
  if (!/^[a-f0-9]{64}$/.test(clientKey)) return false;
  if (/^[a-f0-9]{64}$/.test(stored)) {
    // Existing accounts store the PBKDF2 output. Convert without rehashing the password.
    stored = verifier(
      createHmac("sha256", Buffer.from(stored, "hex")).update("Client Key").digest("hex"),
    );
  }
  return (
    /^v2:[a-f0-9]{64}$/.test(stored) &&
    timingSafeEqual(Buffer.from(verifier(clientKey)), Buffer.from(stored))
  );
}
