import { describe, it, expect } from "vitest";
import { pluralize, productsWord, formatWeight, formatPhone } from "./format";

describe("pluralize", () => {
  const f: [string, string, string] = ["товар", "товара", "товаров"];
  it("1, 21, 101", () => {
    expect(pluralize(1, f)).toBe("товар");
    expect(pluralize(21, f)).toBe("товар");
    expect(pluralize(101, f)).toBe("товар");
  });
  it("2-4, 22-24", () => {
    expect(pluralize(2, f)).toBe("товара");
    expect(pluralize(3, f)).toBe("товара");
    expect(pluralize(24, f)).toBe("товара");
  });
  it("5-20, 11-14", () => {
    expect(pluralize(5, f)).toBe("товаров");
    expect(pluralize(11, f)).toBe("товаров");
    expect(pluralize(14, f)).toBe("товаров");
    expect(pluralize(20, f)).toBe("товаров");
  });
});

describe("productsWord", () => {
  it("работает с числами", () => {
    expect(productsWord(1)).toContain("товар");
    expect(productsWord(2)).toContain("товара");
    expect(productsWord(5)).toContain("товаров");
    expect(productsWord(67)).toContain("товаров");
  });
});

describe("formatWeight", () => {
  it("граммы и килограммы", () => {
    expect(formatWeight(500)).toBe("500 г");
    expect(formatWeight(1000)).toBe("1 кг");
    expect(formatWeight(1500)).toBe("1.5 кг");
    expect(formatWeight(null)).toBeNull();
    expect(formatWeight(0)).toBeNull();
  });
});

describe("formatPhone", () => {
  it("российский номер", () => {
    expect(formatPhone("79141234567")).toBe("+7 (914) 123-45-67");
    expect(formatPhone("89141234567")).toBe("+7 (914) 123-45-67");
  });
});
