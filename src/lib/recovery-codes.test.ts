import { describe, it, expect } from "vitest";
import {
  consumeRecoveryCode,
  generateRecoveryCodeSet,
  hashRecoveryCode,
  parseRecoveryCodes,
} from "./recovery-codes";

// Recovery codes are a security-critical 2FA fallback. The unit tests
// cover the contract: 10 unique codes, single-use consumption, hashing
// stability across normalisation, and resilience against malformed
// persisted JSON.
describe("recovery-codes", () => {
  it("generates 10 unique codes", () => {
    const { plaintext, records } = generateRecoveryCodeSet();
    expect(plaintext).toHaveLength(10);
    expect(records).toHaveLength(10);
    expect(new Set(plaintext).size).toBe(10); // no duplicates
    for (const code of plaintext) {
      expect(code).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/); // Crockford-ish, no 0/O/1/I
    }
  });

  it("hash is stable across casing and trimming", () => {
    const code = "ABCD-2345";
    expect(hashRecoveryCode(code)).toBe(hashRecoveryCode("abcd-2345"));
    expect(hashRecoveryCode(code)).toBe(hashRecoveryCode("  ABCD-2345  "));
  });

  it("consumes a code exactly once", () => {
    const { plaintext, records } = generateRecoveryCodeSet();
    const first = plaintext[0]!;
    const r1 = consumeRecoveryCode(records, first);
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    expect(r1.remaining).toBe(9);

    const r2 = consumeRecoveryCode(r1.updated, first);
    expect(r2.ok).toBe(false);
  });

  it("rejects unknown codes", () => {
    const { records } = generateRecoveryCodeSet();
    const r = consumeRecoveryCode(records, "ZZZZ-ZZZZ");
    expect(r.ok).toBe(false);
  });

  it("parseRecoveryCodes is lenient about garbage", () => {
    expect(parseRecoveryCodes(null)).toEqual([]);
    expect(parseRecoveryCodes("not-an-array")).toEqual([]);
    expect(parseRecoveryCodes([{ codeHash: 123 }])).toEqual([]);
    expect(
      parseRecoveryCodes([{ codeHash: "abc", usedAt: null }])
    ).toEqual([{ codeHash: "abc", usedAt: null }]);
  });
});
