"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { rateLimitWithCleanup } from "@/lib/rate-limit";
import { generateToken, hashToken } from "@/lib/auth-tokens";
import { sendStockNotifyConfirmation } from "@/lib/email";
import { SITE } from "@/lib/site";
import { canUserReviewProduct } from "@/lib/review-eligibility";
import { audit } from "@/lib/audit";

export type ReviewState = {
  ok?: boolean;
  error?: string;
};

const reviewImageSchema = z.object({
  fullKey: z.string().min(1).max(200),
  thumbKey: z.string().min(1).max(200),
});

const reviewSchema = z.object({
  productId: z.string().min(1).max(40),
  rating: z.coerce.number().int().min(1).max(5),
  title: z.string().trim().max(120).optional(),
  content: z.string().trim().min(10, "Минимум 10 символов").max(2000),
  // JSON-encoded array of image refs uploaded via /api/reviews/upload-image
  // before the form is submitted. Cap at 5 images to bound storage growth.
  images: z
    .array(reviewImageSchema)
    .max(5, "Максимум 5 фото")
    .optional()
    .default([]),
});

export async function submitReviewAction(
  _prev: ReviewState,
  formData: FormData
): Promise<ReviewState> {
  const session = await auth();
  if (!session?.user?.id) {
    return { error: "Войдите, чтобы оставить отзыв" };
  }

  const rl = rateLimitWithCleanup(`review:${session.user.id}`, 5, 3600);
  if (!rl.allowed) {
    return { error: "Слишком много отзывов. Попробуйте позже." };
  }

  let imagesRaw: unknown = [];
  const imagesJson = formData.get("images");
  if (typeof imagesJson === "string" && imagesJson.length > 0) {
    try {
      imagesRaw = JSON.parse(imagesJson);
    } catch {
      return { error: "Файлы фото повреждены, попробуйте загрузить заново" };
    }
  }

  const parsed = reviewSchema.safeParse({
    productId: formData.get("productId"),
    rating: formData.get("rating"),
    title: formData.get("title") || undefined,
    content: formData.get("content"),
    images: imagesRaw,
  });
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Проверьте поля",
    };
  }

  const product = await db.product.findUnique({
    where: { id: parsed.data.productId },
    select: { id: true, slug: true },
  });
  if (!product) return { error: "Товар не найден" };

  // Verified-buyer gate (Wildberries / Ozon convention). Only users who own
  // the product (DELIVERED or REFUNDED order) can submit a review. The
  // single source of truth lives in `lib/review-eligibility.ts` so the PDP
  // renderer and this action can never disagree.
  const eligible = await canUserReviewProduct(session.user.id, product.id);
  if (!eligible) {
    return {
      error:
        "Отзыв можно оставить только на купленный и полученный товар. Когда заказ будет в статусе «Доставлен» — вы сможете написать отзыв здесь.",
    };
  }

  const user = await db.user.findUnique({
    where: { id: session.user.id },
    select: { name: true, email: true },
  });

  // isApproved=false: requires admin moderation before publishing.
  // The DB enforces `@@unique([userId, productId])` so the second review
  // attempt by the same user is rejected at the constraint level — we catch
  // it and return a friendly message instead of letting Prisma's P2002
  // bubble up to the user.
  try {
    await db.review.create({
      data: {
        productId: product.id,
        userId: session.user.id,
        authorName: user?.name ?? user?.email?.split("@")[0] ?? "Покупатель",
        rating: parsed.data.rating,
        title: parsed.data.title,
        content: parsed.data.content,
        isApproved: false,
        // The `eligible` check above guarantees this — store explicitly so
        // the PDP can render the «Покупатель» badge without re-querying.
        isVerifiedBuyer: true,
        images:
          parsed.data.images.length > 0
            ? {
                create: parsed.data.images.map((img, i) => ({
                  fullKey: img.fullKey,
                  thumbKey: img.thumbKey,
                  sortOrder: i,
                })),
              }
            : undefined,
      },
    });
  } catch (e) {
    if (
      e instanceof Error &&
      "code" in e &&
      (e as { code?: string }).code === "P2002"
    ) {
      return { error: "Вы уже оставляли отзыв на этот товар." };
    }
    throw e;
  }

  await audit({
    type: "review.submitted",
    userId: session.user.id,
    meta: {
      productId: product.id,
      rating: parsed.data.rating,
      withImages: parsed.data.images.length,
    },
  });

  revalidatePath(`/p/${product.slug}`);
  return { ok: true };
}

const stockNotifySchema = z.object({
  productId: z.string().min(1),
  email: z.string().email("Введите корректный email"),
});

export type StockNotifyState = {
  ok?: boolean;
  error?: string;
};

export async function notifyStockAction(
  _prev: StockNotifyState,
  formData: FormData
): Promise<StockNotifyState> {
  const email = String(formData.get("email") ?? "").toLowerCase();
  const rl = rateLimitWithCleanup(`stock-notify:${email}`, 3, 3600);
  if (!rl.allowed) {
    return { error: "Слишком много заявок. Попробуйте позже." };
  }

  const parsed = stockNotifySchema.safeParse({
    productId: formData.get("productId"),
    email,
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Проверьте поля" };
  }

  // Double-opt-in: store the request unconfirmed, mail a confirmation link.
  // Without this anyone can submit foreign emails to flood mailboxes once we
  // start sending real "back in stock" alerts.
  const product = await db.product.findUnique({
    where: { id: parsed.data.productId },
    select: { id: true, name: true, slug: true },
  });
  if (!product) return { error: "Товар не найден" };

  const existing = await db.stockNotifyRequest.findUnique({
    where: {
      productId_email: {
        productId: parsed.data.productId,
        email: parsed.data.email,
      },
    },
  });
  if (existing?.confirmedAt) {
    return { ok: true };
  }

  const { plain, hash } = generateToken();
  await db.stockNotifyRequest.upsert({
    where: {
      productId_email: {
        productId: parsed.data.productId,
        email: parsed.data.email,
      },
    },
    create: {
      productId: parsed.data.productId,
      email: parsed.data.email,
      confirmTokenHash: hash,
    },
    update: { confirmTokenHash: hash, notifiedAt: null },
  });
  void sendStockNotifyConfirmation(parsed.data.email, {
    productName: product.name,
    confirmUrl: `${SITE.url}/stock-notify/confirm?token=${encodeURIComponent(plain)}`,
  });
  return { ok: true };
}

export async function confirmStockNotifyAction(
  rawToken: string
): Promise<{ ok: true; productSlug: string } | { ok: false; error: string }> {
  if (!rawToken || rawToken.length < 10) {
    return { ok: false, error: "Ссылка недействительна" };
  }
  const tokenHash = hashToken(rawToken);
  const req = await db.stockNotifyRequest.findUnique({
    where: { confirmTokenHash: tokenHash },
    include: { product: { select: { slug: true } } },
  });
  if (!req) return { ok: false, error: "Ссылка недействительна или устарела" };

  await db.stockNotifyRequest.update({
    where: { id: req.id },
    data: { confirmedAt: new Date(), confirmTokenHash: null },
  });
  return { ok: true, productSlug: req.product.slug };
}
