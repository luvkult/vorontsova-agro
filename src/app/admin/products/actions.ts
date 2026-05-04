"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { deleteFromStorage } from "@/lib/storage";

export type ProductActionState = {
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

const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// Numbers in forms come as strings; coerce + validate. All prices in копейках.
const productSchema = z.object({
  id: z.string().min(1).max(40).optional(),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .regex(slugRegex, "Только латиница, цифры и дефис"),
  sku: z.string().trim().min(2).max(60),
  name: z.string().trim().min(2, "Минимум 2 символа").max(200),
  shortDesc: z.string().trim().max(500).optional().or(z.literal("").transform(() => undefined)),
  description: z.string().trim().max(10000).optional().or(z.literal("").transform(() => undefined)),
  categoryId: z.string().min(1).max(40),
  brandId: z.string().max(40).optional().or(z.literal("").transform(() => undefined)),
  basePrice: z.coerce.number().int().min(0).max(99_999_999, "До 999 999,99 ₽"),
  comparePrice: z.coerce
    .number()
    .int()
    .min(0)
    .max(99_999_999)
    .optional()
    .or(z.literal("").transform(() => undefined)),
  isActive: z
    .union([z.literal("on"), z.literal("off"), z.literal("")])
    .optional()
    .transform((v) => v === "on"),
  isFeatured: z
    .union([z.literal("on"), z.literal("off"), z.literal("")])
    .optional()
    .transform((v) => v === "on"),
  isHit: z
    .union([z.literal("on"), z.literal("off"), z.literal("")])
    .optional()
    .transform((v) => v === "on"),
  isNew: z
    .union([z.literal("on"), z.literal("off"), z.literal("")])
    .optional()
    .transform((v) => v === "on"),
  isTechnicallyComplex: z
    .union([z.literal("on"), z.literal("off"), z.literal("")])
    .optional()
    .transform((v) => v === "on"),
  warranty: z.string().trim().max(80).optional().or(z.literal("").transform(() => undefined)),
  countryOfOrigin: z.string().trim().max(80).optional().or(z.literal("").transform(() => undefined)),
});

export async function saveProductAction(
  _prev: ProductActionState,
  formData: FormData
): Promise<ProductActionState> {
  await requireAdminRole();

  const parsed = productSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return {
      error: "Проверьте поля",
      fieldErrors: Object.fromEntries(
        parsed.error.issues.map((i) => [i.path[0]?.toString() ?? "form", i.message])
      ),
    };
  }
  const data = parsed.data;

  // comparePrice must be > basePrice if set; otherwise the «-X%» badge is wrong.
  if (
    data.comparePrice !== undefined &&
    data.comparePrice !== 0 &&
    data.comparePrice <= data.basePrice
  ) {
    return {
      error: "Цена «было» должна быть выше актуальной цены",
      fieldErrors: { comparePrice: "Должна быть выше basePrice" },
    };
  }

  // Confirm category exists — silent FK error is bad UX.
  const category = await db.category.findUnique({
    where: { id: data.categoryId },
    select: { id: true },
  });
  if (!category) return { error: "Категория не найдена" };

  if (data.brandId) {
    const brand = await db.brand.findUnique({
      where: { id: data.brandId },
      select: { id: true },
    });
    if (!brand) return { error: "Бренд не найден" };
  }

  try {
    if (data.id) {
      await db.product.update({
        where: { id: data.id },
        data: {
          slug: data.slug,
          sku: data.sku,
          name: data.name,
          shortDesc: data.shortDesc,
          description: data.description,
          categoryId: data.categoryId,
          brandId: data.brandId ?? null,
          basePrice: data.basePrice,
          comparePrice: data.comparePrice ?? null,
          isActive: data.isActive,
          isFeatured: data.isFeatured,
          isHit: data.isHit,
          isNew: data.isNew,
          isTechnicallyComplex: data.isTechnicallyComplex,
          warranty: data.warranty,
          countryOfOrigin: data.countryOfOrigin,
        },
      });
    } else {
      const created = await db.product.create({
        data: {
          slug: data.slug,
          sku: data.sku,
          name: data.name,
          shortDesc: data.shortDesc,
          description: data.description,
          categoryId: data.categoryId,
          brandId: data.brandId ?? null,
          basePrice: data.basePrice,
          comparePrice: data.comparePrice ?? null,
          isActive: data.isActive,
          isFeatured: data.isFeatured,
          isHit: data.isHit,
          isNew: data.isNew,
          isTechnicallyComplex: data.isTechnicallyComplex,
          warranty: data.warranty,
          countryOfOrigin: data.countryOfOrigin,
          // Every product needs at least one variant for cart logic; create
          // a default one with stock=0 so the admin can immediately edit it.
          variants: {
            create: {
              sku: `${data.sku}-DEFAULT`,
              name: data.name,
              priceDelta: 0,
              stock: 0,
            },
          },
        },
      });
      data.id = created.id;
    }
  } catch (e) {
    if (
      e instanceof Error &&
      "code" in e &&
      (e as { code?: string }).code === "P2002"
    ) {
      return { error: "Slug или SKU уже заняты", fieldErrors: { slug: "Уже существует" } };
    }
    throw e;
  }

  revalidatePath("/admin/products");
  revalidatePath(`/p/${data.slug}`);
  updateTag("products");

  return { ok: true };
}

export async function deleteProductAction(productId: string) {
  const session = await requireAdminRole();
  if (session.user.role !== "ADMIN") {
    return { error: "Удаление доступно только администратору" };
  }
  // Soft delete — keeps OrderItem snapshot integrity. Price/stock history
  // and reviews remain readable but the product disappears from the storefront.
  await db.product.update({
    where: { id: productId },
    data: { deletedAt: new Date(), isActive: false },
  });
  await audit({
    type: "admin.order.status",
    actorId: session.user.id,
    meta: { productId, action: "soft-delete" },
  });
  revalidatePath("/admin/products");
  updateTag("products");
  return { ok: true };
}

export async function toggleProductActiveAction(
  productId: string,
  active: boolean
) {
  await requireAdminRole();
  await db.product.update({
    where: { id: productId },
    data: { isActive: active },
  });
  revalidatePath("/admin/products");
  updateTag("products");
  return { ok: true };
}

// --- Variants -------------------------------------------------------------

const variantSchema = z.object({
  id: z.string().min(1).max(40).optional(),
  productId: z.string().min(1).max(40),
  sku: z.string().trim().min(2).max(60),
  name: z.string().trim().min(1).max(120),
  priceDelta: z.coerce.number().int().min(-99_999_999).max(99_999_999),
  stock: z.coerce.number().int().min(0).max(999_999),
  isActive: z
    .union([z.literal("on"), z.literal("off"), z.literal("")])
    .optional()
    .transform((v) => v === "on"),
});

export async function saveVariantAction(
  _prev: ProductActionState,
  formData: FormData
): Promise<ProductActionState> {
  await requireAdminRole();
  const parsed = variantSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return {
      error: "Проверьте поля",
      fieldErrors: Object.fromEntries(
        parsed.error.issues.map((i) => [i.path[0]?.toString() ?? "form", i.message])
      ),
    };
  }
  const data = parsed.data;
  const product = await db.product.findUnique({
    where: { id: data.productId },
    select: { id: true, slug: true },
  });
  if (!product) return { error: "Товар не найден" };

  try {
    if (data.id) {
      await db.productVariant.update({
        where: { id: data.id },
        data: {
          sku: data.sku,
          name: data.name,
          priceDelta: data.priceDelta,
          stock: data.stock,
          isActive: data.isActive,
        },
      });
    } else {
      await db.productVariant.create({
        data: {
          productId: data.productId,
          sku: data.sku,
          name: data.name,
          priceDelta: data.priceDelta,
          stock: data.stock,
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
      return { error: "SKU варианта занят", fieldErrors: { sku: "Уже существует" } };
    }
    throw e;
  }

  revalidatePath(`/admin/products/${data.productId}`);
  revalidatePath(`/p/${product.slug}`);
  updateTag("products");
  return { ok: true };
}

export async function deleteVariantAction(variantId: string) {
  await requireAdminRole();
  // Block delete if any open order is referencing this variant — we keep
  // OrderItem.variantId intact for accounting (54-FZ).
  const inOrder = await db.orderItem.count({ where: { variantId } });
  if (inOrder > 0) {
    return {
      error:
        "Нельзя удалить вариант, который уже был в заказе. Отключите его флагом «Активен» вместо удаления.",
    };
  }
  await db.productVariant.delete({ where: { id: variantId } });
  revalidatePath("/admin/products");
  updateTag("products");
  return { ok: true };
}

// --- Product images ------------------------------------------------------

export async function attachProductImageAction(args: {
  productId: string;
  url: string;
  storageKey?: string | null;
}) {
  await requireAdminRole();
  // Promote to primary if first image — UX detail so the admin doesn't need
  // to click "make primary" right after upload.
  const existingCount = await db.productImage.count({
    where: { productId: args.productId },
  });
  await db.productImage.create({
    data: {
      productId: args.productId,
      url: args.url,
      isPrimary: existingCount === 0,
      sortOrder: existingCount,
    },
  });
  revalidatePath(`/admin/products/${args.productId}`);
  updateTag("products");
  return { ok: true };
}

export async function deleteProductImageAction(imageId: string) {
  await requireAdminRole();
  const image = await db.productImage.findUnique({
    where: { id: imageId },
    select: { productId: true, url: true },
  });
  if (!image) return { error: "Картинка не найдена" };

  await db.productImage.delete({ where: { id: imageId } });
  // If the image lives in our bucket, also remove the object so we don't
  // pay for orphaned storage. URLs from Unsplash/external CDNs are skipped.
  if (image.url.startsWith(process.env.S3_PUBLIC_URL ?? "ZZZNEVERMATCH")) {
    const key = image.url.replace(`${process.env.S3_PUBLIC_URL}/`, "");
    await deleteFromStorage(key).catch(() => {
      // If the object was already removed (manual cleanup), don't fail the
      // metadata delete — DB is the source of truth for "is it on the site".
    });
  }
  revalidatePath(`/admin/products/${image.productId}`);
  updateTag("products");
  return { ok: true };
}

export async function setPrimaryProductImageAction(imageId: string) {
  await requireAdminRole();
  const image = await db.productImage.findUnique({
    where: { id: imageId },
    select: { productId: true },
  });
  if (!image) return { error: "Картинка не найдена" };
  await db.$transaction([
    db.productImage.updateMany({
      where: { productId: image.productId, isPrimary: true },
      data: { isPrimary: false },
    }),
    db.productImage.update({
      where: { id: imageId },
      data: { isPrimary: true },
    }),
  ]);
  revalidatePath(`/admin/products/${image.productId}`);
  updateTag("products");
  return { ok: true };
}
