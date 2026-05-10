import { describe, it, expect } from "vitest";
import { trackingUrlFor, CDEK_STATUS_TO_ORDER, TARIFF } from "./cdek";

describe("cdek.trackingUrlFor", () => {
  it("returns null when neither uuid nor cdekNumber is provided", () => {
    expect(trackingUrlFor(null, null)).toBeNull();
    expect(trackingUrlFor(undefined, undefined)).toBeNull();
    expect(trackingUrlFor("", "")).toBeNull();
  });

  it("prefers cdekNumber when both are present", () => {
    const url = trackingUrlFor("uuid-123", "1543210987");
    expect(url).toContain("order_id=1543210987");
    expect(url).not.toContain("uuid-123");
  });

  it("falls back to uuid when only it is provided", () => {
    expect(trackingUrlFor("abc-uuid", null)).toBe(
      "https://www.cdek.ru/ru/tracking?order_id=abc-uuid",
    );
  });

  it("URL-encodes ids that contain special chars", () => {
    expect(trackingUrlFor(null, "a b/c")).toBe(
      "https://www.cdek.ru/ru/tracking?order_id=a%20b%2Fc",
    );
  });
});

describe("cdek.CDEK_STATUS_TO_ORDER", () => {
  it("maps every CDEK lifecycle status onto an Order status", () => {
    const values = new Set(Object.values(CDEK_STATUS_TO_ORDER));
    expect(values.size).toBeGreaterThan(0);
    for (const v of values) {
      expect(["PROCESSING", "SHIPPED", "DELIVERED", "CANCELLED"]).toContain(v);
    }
  });
});

describe("cdek.TARIFF", () => {
  it("uses the well-known tariff codes from CDEK docs", () => {
    expect(TARIFF.DOOR_TO_PVZ).toBe(136);
    expect(TARIFF.DOOR_TO_DOOR).toBe(139);
    expect(TARIFF.EXPRESS_DOOR_DOOR).toBe(233);
  });
});
