"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

// Cap kept below the 600_000 RUB threshold from FZ-115 (anti money-laundering),
// which would require payer identification.
export const CART_LIMITS = {
  MAX_QUANTITY_PER_ITEM: 99,
  MAX_DISTINCT_ITEMS: 50,
  // 599_999 RUB — just below the FZ-115 identification threshold.
  MAX_ORDER_TOTAL: 599_999_00,
} as const;

export type CartItem = {
  productId: string;
  variantId?: string;
  slug: string;
  name: string;
  brand?: string;
  imageUrl?: string;
  unitPrice: number; // kopecks
  quantity: number;
  maxStock?: number;
};

export type CartAddResult =
  | { ok: true }
  | {
      ok: false;
      reason: "max_distinct" | "max_quantity" | "max_total" | "out_of_stock";
    };

export type AppliedCoupon = {
  code: string;
  type: "PERCENT" | "FIXED";
  value: number; // % or kopecks
  maxDiscount: number | null;
  minOrderTotal: number;
  description: string | null;
};

type CartState = {
  items: CartItem[];
  coupon: AppliedCoupon | null;
  add: (item: CartItem) => CartAddResult;
  remove: (productId: string, variantId?: string) => void;
  setQuantity: (
    productId: string,
    variantId: string | undefined,
    qty: number
  ) => void;
  inc: (productId: string, variantId?: string) => CartAddResult;
  dec: (productId: string, variantId?: string) => void;
  clear: () => void;
  applyCoupon: (coupon: AppliedCoupon) => void;
  removeCoupon: () => void;
};

const matchKey = (
  a: CartItem | undefined,
  productId: string,
  variantId?: string
) =>
  !!a &&
  a.productId === productId &&
  (a.variantId ?? null) === (variantId ?? null);

const itemCap = (item: CartItem) =>
  Math.min(item.maxStock ?? CART_LIMITS.MAX_QUANTITY_PER_ITEM, CART_LIMITS.MAX_QUANTITY_PER_ITEM);

const subtotalOf = (items: CartItem[]) =>
  items.reduce((s, i) => s + i.unitPrice * i.quantity, 0);

export const useCart = create<CartState>()(
  persist(
    (set, get) => ({
      items: [],
      coupon: null,

      add: (item) => {
        const state = get();
        const existing = state.items.find((i) =>
          matchKey(i, item.productId, item.variantId)
        );
        if (!existing && state.items.length >= CART_LIMITS.MAX_DISTINCT_ITEMS) {
          return { ok: false, reason: "max_distinct" };
        }

        const currentQty = existing?.quantity ?? 0;
        const desiredQty = currentQty + item.quantity;

        // Check stock first so the user sees "out_of_stock" instead of a false "max_quantity".
        if (item.maxStock !== undefined && desiredQty > item.maxStock) {
          return { ok: false, reason: "out_of_stock" };
        }
        if (desiredQty > CART_LIMITS.MAX_QUANTITY_PER_ITEM) {
          return { ok: false, reason: "max_quantity" };
        }

        const newSubtotal =
          subtotalOf(state.items) +
          item.unitPrice * item.quantity;
        if (newSubtotal > CART_LIMITS.MAX_ORDER_TOTAL) {
          return { ok: false, reason: "max_total" };
        }

        set(() => {
          if (existing) {
            return {
              items: state.items.map((i) =>
                matchKey(i, item.productId, item.variantId)
                  ? { ...i, quantity: desiredQty }
                  : i
              ),
            };
          }
          return { items: [...state.items, { ...item, quantity: item.quantity }] };
        });
        return { ok: true };
      },

      remove: (productId, variantId) =>
        set((state) => ({
          items: state.items.filter((i) => !matchKey(i, productId, variantId)),
        })),

      setQuantity: (productId, variantId, qty) =>
        set((state) => ({
          items: state.items
            .map((i) =>
              matchKey(i, productId, variantId)
                ? { ...i, quantity: Math.max(1, Math.min(qty, itemCap(i))) }
                : i
            )
            .filter((i) => i.quantity > 0),
        })),

      inc: (productId, variantId) => {
        const state = get();
        const item = state.items.find((i) =>
          matchKey(i, productId, variantId)
        );
        if (!item) return { ok: false, reason: "max_quantity" };
        // Distinguish stock cap from the hard cap (99).
        const stockLimit = item.maxStock;
        if (stockLimit !== undefined && item.quantity >= stockLimit) {
          return { ok: false, reason: "out_of_stock" };
        }
        if (item.quantity >= CART_LIMITS.MAX_QUANTITY_PER_ITEM) {
          return { ok: false, reason: "max_quantity" };
        }
        if (
          subtotalOf(state.items) + item.unitPrice >
          CART_LIMITS.MAX_ORDER_TOTAL
        ) {
          return { ok: false, reason: "max_total" };
        }
        set({
          items: state.items.map((i) =>
            matchKey(i, productId, variantId)
              ? { ...i, quantity: i.quantity + 1 }
              : i
          ),
        });
        return { ok: true };
      },

      dec: (productId, variantId) =>
        set((state) => ({
          items: state.items
            .map((i) =>
              matchKey(i, productId, variantId)
                ? { ...i, quantity: i.quantity - 1 }
                : i
            )
            .filter((i) => i.quantity > 0),
        })),

      clear: () => set({ items: [], coupon: null }),
      applyCoupon: (coupon) => set({ coupon }),
      removeCoupon: () => set({ coupon: null }),
    }),
    {
      name: "alex-cart",
      // v3 (2026-05-04): drops persisted carts whose `productId`s reference
      // pre-reseed product rows. Was producing "Товары не найдены" on
      // /checkout submit because IDs in localStorage had no matching row.
      // We can't validate against the server from a client migrate fn —
      // safest is to start fresh on this single bump.
      version: 3,
      migrate: (persisted: unknown, version: number) => {
        const safe = persisted as
          | { items?: CartItem[]; coupon?: AppliedCoupon | null }
          | null
          | undefined;
        if (version < 3) {
          return { items: [], coupon: null };
        }
        return {
          items: Array.isArray(safe?.items) ? safe.items : [],
          coupon: safe?.coupon ?? null,
        };
      },
    }
  )
);

export function selectCount(state: CartState): number {
  return state.items.length;
}

export function selectTotalQuantity(state: CartState): number {
  return state.items.reduce((s, i) => s + i.quantity, 0);
}

export function selectSubtotal(state: CartState): number {
  return state.items.reduce((s, i) => s + i.unitPrice * i.quantity, 0);
}

export function selectDiscount(state: CartState): number {
  if (!state.coupon) return 0;
  const subtotal = state.items.reduce(
    (s, i) => s + i.unitPrice * i.quantity,
    0
  );
  if (subtotal < state.coupon.minOrderTotal) return 0;
  let discount =
    state.coupon.type === "PERCENT"
      ? Math.round((subtotal * state.coupon.value) / 100)
      : state.coupon.value;
  if (state.coupon.maxDiscount) {
    discount = Math.min(discount, state.coupon.maxDiscount);
  }
  return Math.min(discount, subtotal);
}

export function selectItemQuantity(productId: string, variantId?: string) {
  return (state: CartState): number => {
    const item = state.items.find(
      (i) =>
        i.productId === productId &&
        (i.variantId ?? null) === (variantId ?? null)
    );
    return item?.quantity ?? 0;
  };
}
