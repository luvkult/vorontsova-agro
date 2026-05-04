/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, beforeEach } from "vitest";
import { useCart, selectCount, selectSubtotal } from "./cart-store";

const sample = {
  productId: "p1",
  slug: "test-product",
  name: "Тестовый товар",
  unitPrice: 10000,
  quantity: 1,
};

describe("cart store", () => {
  beforeEach(() => {
    useCart.getState().clear();
  });

  it("добавляет товар", () => {
    useCart.getState().add(sample);
    expect(useCart.getState().items).toHaveLength(1);
    expect(selectCount(useCart.getState())).toBe(1);
  });

  it("увеличивает количество для одинакового товара", () => {
    useCart.getState().add({ ...sample, quantity: 2 });
    useCart.getState().add({ ...sample, quantity: 3 });
    expect(useCart.getState().items).toHaveLength(1);
    expect(useCart.getState().items[0].quantity).toBe(5);
  });

  it("разделяет товары по variantId", () => {
    useCart.getState().add({ ...sample, variantId: "v1" });
    useCart.getState().add({ ...sample, variantId: "v2" });
    expect(useCart.getState().items).toHaveLength(2);
  });

  it("inc/dec работают", () => {
    useCart.getState().add(sample);
    useCart.getState().inc("p1");
    expect(useCart.getState().items[0].quantity).toBe(2);
    useCart.getState().dec("p1");
    expect(useCart.getState().items[0].quantity).toBe(1);
  });

  it("dec до 0 удаляет позицию", () => {
    useCart.getState().add(sample);
    useCart.getState().dec("p1");
    expect(useCart.getState().items).toHaveLength(0);
  });

  it("subtotal", () => {
    useCart.getState().add({ ...sample, unitPrice: 10000, quantity: 2 });
    useCart.getState().add({
      ...sample,
      productId: "p2",
      unitPrice: 5000,
      quantity: 1,
    });
    expect(selectSubtotal(useCart.getState())).toBe(25000);
  });

  it("ограничивает количеством на складе", () => {
    useCart.getState().add({ ...sample, maxStock: 3, quantity: 1 });
    useCart.getState().inc("p1");
    useCart.getState().inc("p1");
    useCart.getState().inc("p1");
    useCart.getState().inc("p1");
    expect(useCart.getState().items[0].quantity).toBe(3);
  });
});
