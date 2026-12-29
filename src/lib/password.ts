// Match the original PBKDF2 parameters, including the UTF-8 hex salt string.
// Web Crypto runs in the browser, outside the Workers PBKDF2 iteration cap.
const utf8 = new TextEncoder();
const hex = (bytes: Uint8Array) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
export function newSalt() {
  return hex(crypto.getRandomValues(new Uint8Array(16)));
}
export async function clientKey(password: string, salt: string) {
  const input = await crypto.subtle.importKey("raw", utf8.encode(password), "PBKDF2", false, [
    "deriveKey",
  ]);
  const derived = await crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt: utf8.encode(salt), iterations: 600000 },
    input,
    { name: "HMAC", hash: "SHA-256", length: 256 },
    false,
    ["sign"],
  );
  return hex(new Uint8Array(await crypto.subtle.sign("HMAC", derived, utf8.encode("Client Key"))));
}
