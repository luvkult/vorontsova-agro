import Image from "next/image";
import Link from "next/link";
import { Star } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CartLineControl } from "@/components/cart/cart-line-control";
import { WishlistToggle } from "@/components/wishlist-toggle";
import { discountPercent, formatPrice } from "@/lib/money";

export type ProductCardProps = {
  productId: string;
  slug: string;
  name: string;
  shortDesc?: string | null;
  basePrice: number;
  comparePrice?: number | null;
  imageUrl?: string | null;
  brandName?: string | null;
  categoryName?: string | null;
  ratingAvg?: number | null;
  ratingCount?: number | null;
  isHit?: boolean;
  isNew?: boolean;
  inStock?: boolean;
  stock?: number;
  // Optional content rendered inside the card body, after the price + cart
  // row. Used by /account/wishlist to attach stock / price-drop alert
  // toggles INSIDE the card, so card hover-lift moves them as one unit
  // (no visual gap / jitter that appeared when toggles sat in a sibling
  // container outside the article).
  bottomSlot?: React.ReactNode;
};

const FALLBACK_EYEBROW = "Воронцова Агро";

export function ProductCard({
  productId,
  slug,
  name,
  basePrice,
  comparePrice,
  imageUrl,
  brandName,
  categoryName,
  ratingAvg,
  ratingCount,
  isHit,
  isNew,
  inStock = true,
  stock,
  bottomSlot,
}: ProductCardProps) {
  const discount = discountPercent(basePrice, comparePrice ?? null);
  const eyebrow = brandName ?? categoryName ?? FALLBACK_EYEBROW;

  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-card card-hover">
      <Link
        href={`/p/${slug}`}
        aria-label={name}
        className="relative block aspect-[4/3] overflow-hidden bg-secondary/40"
      >
        {imageUrl ? (
          <Image
            src={imageUrl}
            alt={name}
            fill
            sizes="(min-width: 1280px) 22vw, (min-width: 1024px) 28vw, (min-width: 640px) 45vw, 90vw"
            className="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="grid size-full place-items-center text-muted-foreground">
            нет фото
          </div>
        )}

        <div className="absolute left-2 top-2 flex flex-col gap-1.5">
          {discount && (
            <Badge className="h-auto rounded-md border-0 bg-red-600 px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-white shadow-sm">
              −{discount}%
            </Badge>
          )}
          {isHit && (
            <Badge className="h-auto rounded-md border-0 bg-ochre px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-white shadow-sm">
              Хит
            </Badge>
          )}
          {isNew && (
            <Badge className="h-auto rounded-md border-0 bg-emerald-600 px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-white shadow-sm">
              Новинка
            </Badge>
          )}
          {!inStock && (
            <Badge className="h-auto rounded-md border-0 bg-zinc-700 px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-white shadow-sm">
              Под заказ
            </Badge>
          )}
        </div>

      </Link>

      <div className="absolute right-2 top-2 z-20">
        <WishlistToggle productId={productId} productName={name} />
      </div>

      <div className="flex flex-1 flex-col gap-2 p-4">
        <span className="min-h-4 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
          {eyebrow}
        </span>

        <Link
          href={`/p/${slug}`}
          className="line-clamp-2 min-h-10 text-sm font-medium leading-snug hover:text-brand after:absolute after:inset-0 after:content-['']"
        >
          {name}
        </Link>

        <div className="flex min-h-5 items-center gap-1.5 text-xs text-muted-foreground">
          {ratingCount && ratingCount > 0 ? (
            <>
              <Star className="size-3.5 fill-ochre stroke-ochre" />
              <span className="font-medium text-foreground">
                {ratingAvg?.toFixed(1)}
              </span>
              <span>·</span>
              <span>{ratingCount} отзыв.</span>
            </>
          ) : (
            <span>Нет отзывов</span>
          )}
        </div>

        <div className="relative z-10 mt-auto space-y-2.5 pt-1">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="whitespace-nowrap font-heading text-lg font-bold leading-tight tabular-nums">
              {formatPrice(basePrice)}
            </span>
            {comparePrice && comparePrice > basePrice && (
              <span className="whitespace-nowrap text-xs text-muted-foreground line-through tabular-nums">
                {formatPrice(comparePrice)}
              </span>
            )}
          </div>
          {inStock ? (
            <CartLineControl
              productId={productId}
              slug={slug}
              name={name}
              brand={brandName ?? undefined}
              imageUrl={imageUrl ?? undefined}
              unitPrice={basePrice}
              maxStock={stock}
              size="sm"
              layout="stacked"
              minusBehaviorAtOne="remove"
            />
          ) : (
            <Button
              size="sm"
              variant="outline"
              disabled
              className="h-10 w-full rounded-full"
            >
              Под заказ
            </Button>
          )}
          {bottomSlot && (
            <div className="relative z-10 -mx-4 mt-1 border-t border-border/60 px-4 pt-2.5">
              {bottomSlot}
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
