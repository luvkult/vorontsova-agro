"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { auth } from "@/auth";
import { db } from "@/lib/db";

export type CategoryActionState = {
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

const categorySchema = z.object({
  id: z.string().min(1).max(40).optional(),
  parentId: z
    .string()
    .max(40)
    .optional()
    .or(z.literal("").transform(() => undefined)),
  name: z.string().trim().min(2).max(120),
  slug: z.string().trim().min(2).max(80).regex(slugRegex, "Только латиница и -"),
  description: z.string().trim().max(2000).optional(),
  imageUrl: z.string().trim().url().max(500).optional().or(z.literal("").transform(() => undefined)),
  sortOrder: z.coerce.number().int().min(0).max(9999).optional().default(0),
  isActive: z
    .union([z.literal("on"), z.literal("off"), z.literal("")])
    .optional()
    .transform((v) => v === "on"),
});

export async function saveCategoryAction(
  _prev: CategoryActionState,
  formData: FormData
): Promise<CategoryActionState> {
  await requireAdminRole();
  const parsed = categorySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return {
      error: "Проверьте поля",
      fieldErrors: Object.fromEntries(
        parsed.error.issues.map((i) => [i.path[0]?.toString() ?? "form", i.message])
      ),
    };
  }
  const data = parsed.data;
  // A category cannot be its own parent (loop guard).
  if (data.id && data.parentId === data.id) {
    return { error: "Категория не может быть родителем самой себе" };
  }
  try {
    if (data.id) {
      await db.category.update({
        where: { id: data.id },
        data: {
          name: data.name,
          slug: data.slug,
          parentId: data.parentId ?? null,
          description: data.description ?? null,
          imageUrl: data.imageUrl ?? null,
          sortOrder: data.sortOrder ?? 0,
          isActive: data.isActive,
        },
      });
    } else {
      await db.category.create({
        data: {
          name: data.name,
          slug: data.slug,
          parentId: data.parentId ?? null,
          description: data.description ?? null,
          imageUrl: data.imageUrl ?? null,
          sortOrder: data.sortOrder ?? 0,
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
      return { error: "Slug уже занят", fieldErrors: { slug: "Уже существует" } };
    }
    throw e;
  }

  revalidatePath("/admin/categories");
  revalidatePath("/catalog");
  updateTag("categories");
  return { ok: true };
}

export async function deleteCategoryAction(categoryId: string) {
  const session = await requireAdminRole();
  if (session.user.role !== "ADMIN") {
    return { error: "Доступно только администратору" };
  }
  // Block delete if any product references this category — soft path: move
  // products first or mark category inactive.
  const productsCount = await db.product.count({
    where: { categoryId, deletedAt: null },
  });
  if (productsCount > 0) {
    return {
      error: `В категории ${productsCount} товар(ов). Сначала перенесите их в другую категорию или отключите эту флагом «Активна».`,
    };
  }
  const childCount = await db.category.count({ where: { parentId: categoryId } });
  if (childCount > 0) {
    return {
      error: "Сначала удалите или перенесите подкатегории.",
    };
  }
  await db.category.delete({ where: { id: categoryId } });
  revalidatePath("/admin/categories");
  revalidatePath("/catalog");
  updateTag("categories");
  return { ok: true };
}
