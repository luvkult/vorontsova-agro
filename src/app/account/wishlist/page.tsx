import { redirect } from "next/navigation";
import Link from "next/link";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { ProductCard } from "@/components/product-card";
import { WishlistAlertToggles } from "./wishlist-alert-toggles";
import { ClearWishlistButton } from "./clear-wishlist-button";

export const metadata = { title: "Избранное" };

export default async function WishlistPage() {
  const session = await auth();
  if (!session?.user) redirect("/sign-in?next=/account/wishlist");

  const items = await db.wishlistItem.findMany({
    where: { userId: session.user.id },
    orderBy: { createdAt: "desc" },
    include: {
      product: {
        include: {
          brand: { select: { name: true } },
          category: { select: { name: true } },
          images: { where: { isPrimary: true }, take: 1 },
          variants: { take: 1, select: { stock: true } },
        },
      },
    },
  });

  if (items.length === 0) {
    return (
      <div className="rounded-3xl border border-dashed border-border bg-card/40 p-10 text-center text-muted-foreground">
        В избранном пусто.{" "}
        <Link
          href="/catalog"
          className="font-medium text-brand hover:underline"
        >
          Перейти к каталогу
        </Link>
      </div>
    );
  }

  return (
    <section>
      {/* Stack on mobile, side-by-side from sm+: prevents the count text from
          wrapping to two lines and the «Очистить» button from being clipped
          on narrow viewports. */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between sm:gap-3">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 className="font-heading text-xl font-semibold">Избранное</h2>
          <span className="whitespace-nowrap text-sm text-muted-foreground">
            {items.length}{" "}
            {items.length === 1
              ? "товар"
              : items.length < 5
                ? "товара"
                : "товаров"}
          </span>
        </div>
        <div className="self-end sm:self-auto">
          <ClearWishlistButton count={items.length} />
        </div>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-5 lg:grid-cols-4">
        {items.map((w) => {
          const inStock = (w.product.variants[0]?.stock ?? 0) > 0;
          return (
            <ProductCard
              key={w.id}
              productId={w.product.id}
              slug={w.product.slug}
              name={w.product.name}
              basePrice={w.product.basePrice}
              comparePrice={w.product.comparePrice}
              imageUrl={w.product.images[0]?.url}
              brandName={w.product.brand?.name}
              categoryName={w.product.category?.name}
              ratingAvg={w.product.ratingAvg}
              ratingCount={w.product.ratingCount}
              isHit={w.product.isHit}
              isNew={w.product.isNew}
              inStock={inStock}
              stock={w.product.variants[0]?.stock}
              bottomSlot={
                <WishlistAlertToggles
                  itemId={w.id}
                  initialNotifyOnStock={w.notifyOnStock}
                  initialNotifyPriceBelow={w.notifyPriceBelow}
                  inStock={inStock}
                  basePrice={w.product.basePrice}
                />
              }
            />
          );
        })}
      </div>
    </section>
  );
}
