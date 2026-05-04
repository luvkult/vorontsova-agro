"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { CouponType } from "@/generated/prisma/enums";

export type CouponActionState = {
  ok?: boolean;
  error?: string;
  fieldErrors?: Record<string, string>;
};

async function requireAdminRole() {
  const session = await auth();
  if (!session?.user) redirect("/sign-in?next=/admin");
  if (session.user.role !== "ADMIN" && session.user.role !== "STAFF") {
    redirect("/");
  }
  return session;
}

const couponSchema = z.object({
  id: z.string().min(1).max(40).optional(),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .min(2)
    .max(40)
    .regex(/^[A-Z0-9-]+$/, "Только латиница, цифры и дефис"),
  type: z.nativeEnum(CouponType),
  value: z.coerce.number().int().min(1, "Минимум 1").max(99_999_999),
  minOrderTotal: z.coerce.number().int().min(0).max(99_999_999).default(0),
  maxDiscount: z.coerce
    .number()
    .int()
    .min(0)
    .max(99_999_999)
    .optional()
    .or(z.literal("").transform(() => undefined)),
  usageLimit: z.coerce
    .number()
    .int()
    .min(1)
    .max(1_000_000)
    .optional()
    .or(z.literal("").transform(() => undefined)),
  perUserLimit: z.coerce
    .number()
    .int()
    .min(1)
    .max(100)
    .optional()
    .or(z.literal("").transform(() => undefined)),
  validFrom: z
    .string()
    .optional()
    .or(z.literal("").transform(() => undefined)),
  validTo: z
    .string()
    .optional()
    .or(z.literal("").transform(() => undefined)),
  description: z.string().trim().max(500).optional(),
  isActive: z
    .union([z.literal("on"), z.literal("off"), z.literal("")])
    .optional()
    .transform((v) => v === "on"),
});

export async function saveCouponAction(
  _prev: CouponActionState,
  formData: FormData
): Promise<CouponActionState> {
  await requireAdminRole();
  const parsed = couponSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return {
      error: "Проверьте поля",
      fieldErrors: Object.fromEntries(
        parsed.error.issues.map((i) => [i.path[0]?.toString() ?? "form", i.message])
      ),
    };
  }
  const data = parsed.data;
  // PERCENT must be 1..100.
  if (data.type === "PERCENT" && (data.value < 1 || data.value > 100)) {
    return {
      error: "Скидка в процентах — от 1 до 100",
      fieldErrors: { value: "1..100 для PERCENT" },
    };
  }
  const validFrom = data.validFrom ? new Date(data.validFrom) : null;
  const validTo = data.validTo ? new Date(data.validTo) : null;
  if (validFrom && validTo && validFrom > validTo) {
    return { error: "Дата начала должна быть раньше даты окончания" };
  }

  try {
    if (data.id) {
      await db.coupon.update({
        where: { id: data.id },
        data: {
          code: data.code,
          type: data.type,
          value: data.value,
          minOrderTotal: data.minOrderTotal,
          maxDiscount: data.maxDiscount ?? null,
          usageLimit: data.usageLimit ?? null,
          perUserLimit: data.perUserLimit ?? null,
          validFrom,
          validTo,
          description: data.description ?? null,
          isActive: data.isActive,
        },
      });
    } else {
      await db.coupon.create({
        data: {
          code: data.code,
          type: data.type,
          value: data.value,
          minOrderTotal: data.minOrderTotal,
          maxDiscount: data.maxDiscount ?? null,
          usageLimit: data.usageLimit ?? null,
          perUserLimit: data.perUserLimit ?? null,
          validFrom,
          validTo,
          description: data.description ?? null,
          isActive: data.isActive,
        },
      });
    }
  } catch (e) {
    if (
      e instanceof Error &&
      "code" in e &&
      (e as { code?: string }).code === "P2002"
    ) {
      return { error: "Код купона уже существует", fieldErrors: { code: "Уже занят" } };
    }
    throw e;
  }

  revalidatePath("/admin/coupons");
  return { ok: true };
}

export async function deleteCouponAction(couponId: string) {
  const session = await requireAdminRole();
  if (session.user.role !== "ADMIN") {
    return { error: "Доступно только администратору" };
  }
  // Don't hard-delete if any orders used it — set inactive instead so
  // historic orders keep their FK reference.
  const used = await db.order.count({ where: { couponId } });
  if (used > 0) {
    await db.coupon.update({
      where: { id: couponId },
      data: { isActive: false },
    });
    revalidatePath("/admin/coupons");
    return {
      ok: true,
      error:
        "Купон уже использован в заказах — отключён, но не удалён физически (требование 54-ФЗ).",
    };
  }
  await db.coupon.delete({ where: { id: couponId } });
  revalidatePath("/admin/coupons");
  return { ok: true };
}

// Reset the global usage counter back to 0 — useful for re-launching a
// limited promo after testing or after a season ends. Per-user limits are
// derived from `Order.couponId` count so they're not affected by this.
export async function resetCouponUsageAction(couponId: string) {
  const session = await requireAdminRole();
  if (session.user.role !== "ADMIN") {
    return { error: "Доступно только администратору" };
  }
  await db.coupon.update({
    where: { id: couponId },
    data: { usageCount: 0 },
  });
  revalidatePath("/admin/coupons");
  return { ok: true };
}
