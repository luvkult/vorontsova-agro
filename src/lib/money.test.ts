import { describe, it, expect } from "vitest";
import { formatPrice, discountPercent, priceToNumber } from "./money";

describe("formatPrice", () => {
  it("форматирует копейки в RUB", () => {
    // 100_000 kopecks = 1 000 RUB (Intl uses NBSP).
    const formatted = formatPrice(100_000);
    expect(formatted.replace(/ | /g, " ")).toContain("1 000");
    expect(formatted).toContain("₽");
  });
  it("округляет до целых рублей", () => {
    const formatted = formatPrice(123_456);
    expect(formatted).toContain("1");
    expect(formatted).toContain("₽");
  });
});

describe("discountPercent", () => {
  it("возвращает округлённый %", () => {
    expect(discountPercent(80, 100)).toBe(20);
    expect(discountPercent(900, 1000)).toBe(10);
  });
  it("null если нет скидки", () => {
    expect(discountPercent(100, null)).toBeNull();
    expect(discountPercent(100, 100)).toBeNull();
    expect(discountPercent(100, 90)).toBeNull();
  });
});

describe("priceToNumber", () => {
  it("копейки → рубли", () => {
    expect(priceToNumber(123450)).toBe(1234.5);
  });
});
