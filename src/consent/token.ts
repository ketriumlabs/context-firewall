import { randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";

const SCRYPT_KEY_LENGTH = 64;

/** Enrollment tokens use Node's built-in scrypt (no native dependency,
 * unlike argon2 — see docs/threat-model.md for why this project avoids
 * native modules where a stdlib primitive suffices). Format:
 * "scrypt:<salt-hex>:<hash-hex>", self-describing so a future KDF change
 * doesn't break verifying old hashes. */
export function generateToken(): string {
  return `cf_${randomBytes(32).toString("base64url")}`;
}

export function hashToken(token: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(token, salt, SCRYPT_KEY_LENGTH);
  return `scrypt:${salt.toString("hex")}:${hash.toString("hex")}`;
}

export function verifyToken(token: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, saltHex, hashHex] = parts;
  if (!saltHex || !hashHex) return false;

  const salt = Buffer.from(saltHex, "hex");
  const expected = Buffer.from(hashHex, "hex");
  const actual = scryptSync(token, salt, expected.length);

  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function newRequestId(): string {
  return randomUUID();
}
