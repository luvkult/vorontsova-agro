import { createHash, randomBytes } from "node:crypto";

// 2FA recovery codes — single-use, high-entropy alternatives to a TOTP code.
// Format follows GitHub / Google convention: dash-separated alphanumeric
// pairs, e.g. `4F2A-9B3C` (8 visible chars, ~40 bits of entropy each).
// 10 codes per user covers the realistic loss-of-device worst case without
// being annoying to print/store.

const CODE_COUNT = 10;
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // Crockford-ish — no 0/O/1/I confusion

export type RecoveryCodeRecord = {
  codeHash: string;
  usedAt: string | null;
};

function randomCode(): string {
  const bytes = randomBytes(8);
  let s = "";
  for (let i = 0; i < 8; i++) {
    s += ALPHABET[bytes[i] % ALPHABET.length];
  }
  return `${s.slice(0, 4)}-${s.slice(4, 8)}`;
}

export function hashRecoveryCode(code: string): string {
  // SHA-256 of the normalised code (uppercase, dashes preserved). Recovery
  // codes are random + single-use, so a fast hash is appropriate — bcrypt
  // would only slow login. Treat the column like a token, not a password.
  return createHash("sha256").update(code.trim().toUpperCase()).digest("hex");
}

export function generateRecoveryCodeSet(): {
  plaintext: string[];
  records: RecoveryCodeRecord[];
} {
  const plaintext: string[] = [];
  const records: RecoveryCodeRecord[] = [];
  for (let i = 0; i < CODE_COUNT; i++) {
    const code = randomCode();
    plaintext.push(code);
    records.push({ codeHash: hashRecoveryCode(code), usedAt: null });
  }
  return { plaintext, records };
}

export function parseRecoveryCodes(raw: unknown): RecoveryCodeRecord[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (r): r is RecoveryCodeRecord =>
        typeof r === "object" &&
        r !== null &&
        typeof (r as RecoveryCodeRecord).codeHash === "string"
    )
    .map((r) => ({
      codeHash: r.codeHash,
      usedAt: typeof r.usedAt === "string" ? r.usedAt : null,
    }));
}

export function consumeRecoveryCode(
  records: RecoveryCodeRecord[],
  code: string
): { ok: false } | { ok: true; updated: RecoveryCodeRecord[]; remaining: number } {
  const targetHash = hashRecoveryCode(code);
  const idx = records.findIndex((r) => r.codeHash === targetHash && !r.usedAt);
  if (idx < 0) return { ok: false };
  const updated = [...records];
  updated[idx] = { ...updated[idx], usedAt: new Date().toISOString() };
  const remaining = updated.filter((r) => !r.usedAt).length;
  return { ok: true, updated, remaining };
}
