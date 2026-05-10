"use server";

import { z } from "zod";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth-cached";
import type { AppliedCoupon } from "@/lib/cart-store";

export type ApplyCouponResult =
  | { ok: true; coupon: AppliedCoupon }
  | { ok: false; error: string };

const schema = z.object({
  code: z.string().trim().min(1).max(40),
  subtotal: z.number().int().nonnegative(),
});

export async function applyCouponAction(
  rawCode: string,
  subtotal: number
): Promise<ApplyCouponResult> {
  // Coupons require an account so per-user limits can be enforced
  // (otherwise a guest reloads the page and re-applies indefinitely).
  const session = await getSession();
  const userId = session?.user?.id;
  if (!userId) {
    return {
      ok: false,
      error: "Войдите в аккаунт, чтобы применить промокод.",
    };
  }

  const parsed = schema.safeParse({ code: rawCode, subtotal });
  if (!parsed.success) return { ok: false, error: "Введите промокод" };

  const code = parsed.data.code.toUpperCase();
  const coupon = await db.coupon.findUnique({ where: { code } });

  if (!coupon || !coupon.isActive) {
    return { ok: false, error: "Промокод не найден или неактивен" };
  }
  const now = new Date();
  if (coupon.validFrom && coupon.validFrom > now) {
    return { ok: false, error: "Промокод ещё не начал действовать" };
  }
  if (coupon.validTo && coupon.validTo < now) {
    return { ok: false, error: "Срок действия промокода истёк" };
  }
  if (coupon.usageLimit !== null && coupon.usageCount >= coupon.usageLimit) {
    return { ok: false, error: "Промокод больше не действует" };
  }

  // Per-user usage cap: count completed/active orders that already used this
  // coupon by this user. CANCELLED orders don't count against the limit.
  if (coupon.perUserLimit !== null) {
    const used = await db.order.count({
      where: {
        userId,
        couponId: coupon.id,
        status: { not: "CANCELLED" },
      },
    });
    if (used >= coupon.perUserLimit) {
      return {
        ok: false,
        error: "Этим промокодом вы уже воспользовались. Один промокод — один заказ.",
      };
    }
  }

  if (parsed.data.subtotal < coupon.minOrderTotal) {
    const need = (coupon.minOrderTotal - parsed.data.subtotal) / 100;
    return {
      ok: false,
      error: `Минимальная сумма заказа для этого промокода — ${(coupon.minOrderTotal / 100).toLocaleString("ru-RU")} ₽. Не хватает ${need.toLocaleString("ru-RU")} ₽.`,
    };
  }

  return {
    ok: true,
    coupon: {
      code: coupon.code,
      type: coupon.type,
      value: coupon.value,
      maxDiscount: coupon.maxDiscount,
      minOrderTotal: coupon.minOrderTotal,
      description: coupon.description,
    },
  };
}
