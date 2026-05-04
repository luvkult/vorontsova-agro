import {
  ProductCarousel,
  ProductCarouselItem,
} from "@/components/product-carousel";
import { ProductCard } from "@/components/product-card";
import { getRelatedProducts } from "@/lib/queries";

// Server component for the «Похожие товары» strip on PDP. Wrapped in
// Suspense by the parent so the fold (gallery + price + CTA) ships first
// and this row streams in second — better LCP on slow networks.
export async function RelatedSection({
  categoryId,
  productId,
}: {
  categoryId: string;
  productId: string;
}) {
  const related = await getRelatedProducts(categoryId, productId, 4);
  if (related.length === 0) return null;

  return (
    <ProductCarousel title="Похожие товары" itemMinWidth={200}>
      {related.map((p) => (
        <ProductCarouselItem key={p.id}>
          <ProductCard
            productId={p.id}
            slug={p.slug}
            name={p.name}
            basePrice={p.basePrice}
            comparePrice={p.comparePrice}
            imageUrl={p.images[0]?.url}
            brandName={p.brand?.name}
            categoryName={p.category?.name}
            ratingAvg={p.ratingAvg}
            ratingCount={p.ratingCount}
            isHit={p.isHit}
            isNew={p.isNew}
            inStock={(p.variants[0]?.stock ?? 0) > 0}
            stock={p.variants[0]?.stock}
          />
        </ProductCarouselItem>
      ))}
    </ProductCarousel>
  );
}

export function RelatedSkeleton() {
  return (
    <section className="space-y-4">
      <div className="h-7 w-44 animate-pulse rounded-md bg-secondary/60" />
      <div className="flex gap-3 overflow-hidden">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="w-64 shrink-0 space-y-3 rounded-2xl border border-border bg-card p-4"
          >
            <div className="aspect-[4/3] animate-pulse rounded-xl bg-secondary/60" />
            <div className="h-3 w-1/3 animate-pulse rounded bg-secondary/60" />
            <div className="h-4 w-3/4 animate-pulse rounded bg-secondary/60" />
            <div className="h-5 w-1/2 animate-pulse rounded bg-secondary/60" />
          </div>
        ))}
      </div>
    </section>
  );
}
