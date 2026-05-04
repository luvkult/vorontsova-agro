import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin-guard";
import { CategoriesAdmin } from "./categories-admin";

export const metadata = { title: "Админ · Категории" };

export default async function AdminCategoriesPage() {
  await requireAdmin();
  const all = await db.category.findMany({
    orderBy: [{ parentId: "asc" }, { sortOrder: "asc" }, { name: "asc" }],
    include: {
      _count: { select: { products: true } },
    },
  });

  return (
    <CategoriesAdmin
        categories={all.map((c) => ({
          id: c.id,
          parentId: c.parentId,
          name: c.name,
          slug: c.slug,
          description: c.description,
          imageUrl: c.imageUrl,
          sortOrder: c.sortOrder,
          isActive: c.isActive,
          productsCount: c._count.products,
        }))}
      />
  );
}
