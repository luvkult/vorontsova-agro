import "server-only";
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";

// AES-256-GCM at-rest encryption for sensitive secrets stored in the DB
// (e.g. TOTP shared secrets). A leaked DB dump alone is not enough to
// produce valid 2FA codes — the attacker would also need the encryption key.
//
// Key source: TOTP_ENCRYPTION_KEY env var (base64 of 32 bytes). In dev, falls
// back to a key derived from AUTH_SECRET so local setup keeps working.
function getKey(): Buffer {
  const explicit = process.env.TOTP_ENCRYPTION_KEY;
  if (explicit) {
    const buf = Buffer.from(explicit, "base64");
    if (buf.length !== 32) {
      throw new Error(
        "TOTP_ENCRYPTION_KEY must be 32 bytes (base64-encoded)."
      );
    }
    return buf;
  }
  const fallback = process.env.AUTH_SECRET;
  if (!fallback) {
    throw new Error(
      "Set TOTP_ENCRYPTION_KEY (32 random bytes, base64) for at-rest 2FA secret encryption."
    );
  }
  // scrypt with a fixed namespace string keeps the derived key stable across
  // restarts in dev without exposing AUTH_SECRET directly.
  return scryptSync(fallback, "alex-totp-cipher-v1", 32);
}

const PREFIX = "enc:v1:";

export function encryptSecret(plain: string): string {
  const key = getKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return PREFIX + Buffer.concat([iv, tag, ciphertext]).toString("base64");
}

export function decryptSecret(stored: string): string {
  if (!stored.startsWith(PREFIX)) {
    // Legacy plaintext — return as-is so existing rows keep working.
    return stored;
  }
  const buf = Buffer.from(stored.slice(PREFIX.length), "base64");
  const iv = buf.subarray(0, 12);
  const tag = buf.subarray(12, 28);
  const ciphertext = buf.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", getKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
}
