import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin-guard";
import { ProductForm } from "../product-form";

export const metadata = { title: "Админ · Новый товар" };

export default async function AdminNewProductPage() {
  await requireAdmin();
  const [categories, brands] = await Promise.all([
    db.category.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    db.brand.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  return (
    <div className="space-y-6">
      <Link
        href="/admin/products"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ChevronLeft className="size-4" />
        К списку товаров
      </Link>

      <h1 className="font-heading text-3xl font-bold tracking-tight md:text-4xl">
        Новый товар
      </h1>

      <ProductForm mode="create" categories={categories} brands={brands} />
    </div>
  );
}
