// @vitest-environment node
import { pbkdf2Sync } from "node:crypto";
import { it, expect } from "vitest";
import { clientKey, newSalt } from "@/lib/password";
import { verifyKey, verifier } from "@/lib/verifier.server";

it("authenticates the existing D1 password format and its upgraded verifier", async () => {
  const example = "Sample test 例 738!";
  const salt = newSalt();
  const legacy = pbkdf2Sync(example, salt, 600000, 32, "sha256").toString("hex");
  const key = await clientKey(example, salt);
  const updated = verifier(key);
  expect(key).not.toBe(legacy);
  expect(verifyKey(key, legacy)).toBe(true);
  expect(verifyKey(key, updated)).toBe(true);
  expect(verifyKey(legacy, legacy)).toBe(false);
  expect(verifyKey(updated.slice(3), updated)).toBe(false);
  const wrong = await clientKey("wrong password", salt);
  expect(verifyKey(wrong, legacy)).toBe(false);
  expect(verifyKey(wrong, updated)).toBe(false);
  expect(verifyKey(key, "")).toBe(false);
}, 20000);
