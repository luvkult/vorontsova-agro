"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { auth } from "@/auth";
import { db } from "@/lib/db";

const productIdSchema = z.string().min(1).max(40);

export async function toggleWishlistAction(formData: FormData) {
  const session = await auth();
  if (!session?.user?.id) redirect("/sign-in?next=/account/wishlist");

  const parsed = productIdSchema.safeParse(formData.get("productId"));
  if (!parsed.success) return;

  // Verify the product actually exists before creating a wishlist row —
  // otherwise an attacker can spam arbitrary `productId` values into the DB
  // (no FK constraint trip = quiet writes against bogus references).
  const product = await db.product.findUnique({
    where: { id: parsed.data },
    select: { id: true },
  });
  if (!product) return;

  const existing = await db.wishlistItem.findUnique({
    where: {
      userId_productId: { userId: session.user.id, productId: parsed.data },
    },
  });
  if (existing) {
    await db.wishlistItem.delete({ where: { id: existing.id } });
  } else {
    await db.wishlistItem.create({
      data: { userId: session.user.id, productId: parsed.data },
    });
  }
  revalidatePath("/account/wishlist");
}

const alertSchema = z.object({
  itemId: z.string(),
  notifyOnStock: z.boolean().optional(),
  notifyPriceBelow: z.number().int().nullable().optional(),
});

export async function clearWishlistAction() {
  const session = await auth();
  if (!session?.user?.id) return { error: "Требуется вход" };
  const result = await db.wishlistItem.deleteMany({
    where: { userId: session.user.id },
  });
  revalidatePath("/account/wishlist");
  return { ok: true, removed: result.count };
}

export async function updateWishlistAlertsAction(
  itemId: string,
  patch: { notifyOnStock?: boolean; notifyPriceBelow?: number | null }
) {
  const session = await auth();
  if (!session?.user?.id) return { error: "Требуется вход" };

  const parsed = alertSchema.safeParse({ itemId, ...patch });
  if (!parsed.success) return { error: "Неверные данные" };

  const item = await db.wishlistItem.findUnique({ where: { id: itemId } });
  if (!item || item.userId !== session.user.id) {
    return { error: "Товар не найден" };
  }

  await db.wishlistItem.update({
    where: { id: itemId },
    data: {
      ...(patch.notifyOnStock !== undefined
        ? { notifyOnStock: patch.notifyOnStock }
        : {}),
      ...(patch.notifyPriceBelow !== undefined
        ? { notifyPriceBelow: patch.notifyPriceBelow }
        : {}),
    },
  });
  revalidatePath("/account/wishlist");
  return { ok: true };
}
