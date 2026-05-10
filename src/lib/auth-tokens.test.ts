// `server-only` aliased to vitest.server-only-stub.ts via vitest.config.ts.
import { describe, it, expect } from "vitest";
import { generateToken, hashToken } from "./auth-tokens";

describe("auth-tokens", () => {
  it("generateToken returns a base64url plain + sha256 hex hash", () => {
    const { plain, hash } = generateToken();
    expect(plain).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(plain).not.toContain("=");
    expect(plain).not.toContain("+");
    expect(plain).not.toContain("/");
    expect(plain.length).toBeGreaterThanOrEqual(43); // 32 bytes → ≥43 base64url chars
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken(plain)).toBe(hash);
  });

  it("hashToken is deterministic", () => {
    expect(hashToken("hello")).toBe(hashToken("hello"));
  });

  it("hashToken produces different output for different inputs", () => {
    expect(hashToken("hello")).not.toBe(hashToken("HELLO"));
    expect(hashToken("a")).not.toBe(hashToken("b"));
  });

  it("two generateToken calls in a row produce different plaintexts", () => {
    const a = generateToken();
    const b = generateToken();
    expect(a.plain).not.toBe(b.plain);
    expect(a.hash).not.toBe(b.hash);
  });
});
