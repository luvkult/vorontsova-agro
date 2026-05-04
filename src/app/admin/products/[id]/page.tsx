import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin-guard";
import { ProductForm } from "../product-form";
import { VariantsManager } from "./variants-manager";
import { ImagesManager } from "./images-manager";
import { ProductDangerZone } from "./danger-zone";

export const metadata = { title: "Админ · Редактирование товара" };

type Props = { params: Promise<{ id: string }> };

export default async function AdminEditProductPage({ params }: Props) {
  await requireAdmin();
  const { id } = await params;

  const [product, categories, brands] = await Promise.all([
    db.product.findUnique({
      where: { id },
      include: {
        variants: { orderBy: { name: "asc" } },
        images: { orderBy: { sortOrder: "asc" } },
      },
    }),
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

  if (!product) notFound();

  return (
    <div className="space-y-6">
      <Link
        href="/admin/products"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ChevronLeft className="size-4" />
        К списку товаров
      </Link>

      <div>
        <h1 className="font-heading text-3xl font-bold tracking-tight md:text-4xl">
          {product.name}
        </h1>
        <p className="mt-1 font-mono text-xs text-muted-foreground">
          {product.sku} · {product.slug}
        </p>
      </div>

      <ProductForm
        mode="edit"
        defaults={{
          id: product.id,
          slug: product.slug,
          sku: product.sku,
          name: product.name,
          shortDesc: product.shortDesc,
          description: product.description,
          categoryId: product.categoryId,
          brandId: product.brandId,
          basePrice: product.basePrice,
          comparePrice: product.comparePrice,
          isActive: product.isActive,
          isFeatured: product.isFeatured,
          isHit: product.isHit,
          isNew: product.isNew,
          isTechnicallyComplex: product.isTechnicallyComplex,
          warranty: product.warranty,
          countryOfOrigin: product.countryOfOrigin,
        }}
        categories={categories}
        brands={brands}
      />

      <VariantsManager productId={product.id} variants={product.variants} />

      <ImagesManager productId={product.id} images={product.images} />

      <ProductDangerZone productId={product.id} productName={product.name} />
    </div>
  );
}
