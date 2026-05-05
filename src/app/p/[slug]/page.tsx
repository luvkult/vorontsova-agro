import { notFound } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import {
  BadgeCheck,
  Package,
  RefreshCw,
  ShieldCheck,
  Star,
  Truck,
} from "lucide-react";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { ProductCard } from "@/components/product-card";
import {
  ProductCarousel,
  ProductCarouselItem,
} from "@/components/product-carousel";
import {
  RecentlyViewed,
  TrackView,
} from "@/components/recently-viewed";
import { ProductGallery } from "./product-gallery";
import { ProductBackLink } from "./back-link";
import { ReviewForm } from "./review-form";
import { StockNotify } from "./stock-notify";
import { CartLineControl } from "@/components/cart/cart-line-control";
import { WishlistToggle } from "@/components/wishlist-toggle";
import { auth } from "@/auth";
import { Suspense } from "react";
import { getProductBySlug } from "@/lib/queries";
import { canUserReviewProduct } from "@/lib/review-eligibility";
import { RelatedSection, RelatedSkeleton } from "./related-section";
import { discountPercent, formatPrice } from "@/lib/money";
import { formatDate, formatWeight } from "@/lib/format";
import { SITE } from "@/lib/site";

type PDPProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: PDPProps) {
  const { slug } = await params;
  const p = await getProductBySlug(slug);
  if (!p) return { title: "Товар не найден" };
  return {
    title: p.metaTitle ?? p.name,
    description: p.metaDescription ?? p.shortDesc ?? p.description ?? undefined,
  };
}

export default async function ProductPage({ params }: PDPProps) {
  const { slug } = await params;
  const [product, session] = await Promise.all([
    getProductBySlug(slug),
    auth(),
  ]);
  if (!product) notFound();

  const discount = discountPercent(product.basePrice, product.comparePrice);
  const totalStock = product.variants.reduce((s, v) => s + v.stock, 0);
  const inStock = totalStock > 0;
  const maxStock = totalStock;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.description ?? product.shortDesc ?? undefined,
    sku: product.sku,
    image: product.images.map((i) => i.url),
    brand: product.brand
      ? { "@type": "Brand", name: product.brand.name }
      : undefined,
    offers: {
      "@type": "Offer",
      url: `${SITE.url}/p/${product.slug}`,
      priceCurrency: "RUB",
      price: (product.basePrice / 100).toFixed(2),
      availability: inStock
        ? "https://schema.org/InStock"
        : "https://schema.org/PreOrder",
      seller: { "@type": "Organization", name: SITE.name },
    },
    aggregateRating:
      product.ratingCount > 0
        ? {
            "@type": "AggregateRating",
            ratingValue: product.ratingAvg,
            reviewCount: product.ratingCount,
          }
        : undefined,
  };

  return (
    <div className="container-page py-6 md:py-10">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink href="/">Главная</BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbLink href="/catalog">Каталог</BreadcrumbLink>
          </BreadcrumbItem>
          {product.category.parent && (
            <>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbLink
                  href={`/catalog/${product.category.parent.slug}`}
                >
                  {product.category.parent.name}
                </BreadcrumbLink>
              </BreadcrumbItem>
            </>
          )}
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbLink href={`/catalog/${product.category.slug}`}>
              {product.category.name}
            </BreadcrumbLink>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:gap-14 lg:items-start">
        {/* Gallery — 4:3 aspect to match catalog cards (PHOTO-SPEC.md).
            Wrapper is `relative` so the floating mobile back button can
            anchor to the gallery's top-left corner. */}
        <div className="relative lg:sticky lg:top-[var(--sticky-top)]">
          <ProductBackLink fallbackHref={`/catalog/${product.category.slug}`} />
          <ProductGallery
            images={product.images.map((img) => ({
              id: img.id,
              url: img.url,
              alt: img.alt,
            }))}
            productName={product.name}
            badges={{
              discount,
              isHit: product.isHit,
              isNew: product.isNew,
            }}
          />
        </div>

        {/* Details */}
        <div className="space-y-[var(--stack-md)]">
          {product.brand && (
            <Link
              href={`/brand/${product.brand.slug}`}
              className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground hover:text-foreground"
            >
              {product.brand.name}
            </Link>
          )}

          <h1 className="font-heading text-xl font-bold leading-tight tracking-tight hyphens-auto break-words sm:text-2xl sm:hyphens-none sm:break-normal md:text-3xl lg:text-4xl">
            {product.name}
          </h1>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-muted-foreground sm:gap-x-5 sm:gap-y-2 sm:text-sm">
            <span>Артикул: {product.sku}</span>
            {product.ratingCount > 0 ? (
              <span className="flex items-center gap-1.5">
                <Star className="size-3.5 fill-ochre stroke-ochre" />
                <span className="font-medium text-foreground">
                  {product.ratingAvg.toFixed(1)}
                </span>
                <span>· {product.ratingCount} отзыв.</span>
              </span>
            ) : (
              <span>Нет отзывов</span>
            )}
            <span
              className={
                inStock ? "text-success" : "text-destructive"
              }
            >
              {inStock ? "В наличии" : "Под заказ"}
            </span>
          </div>

          {product.shortDesc && (
            <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
              {product.shortDesc}
            </p>
          )}

          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="whitespace-nowrap font-heading text-2xl font-bold leading-tight tabular-nums sm:text-3xl md:text-4xl">
              {formatPrice(product.basePrice)}
            </span>
            {product.comparePrice && product.comparePrice > product.basePrice && (
              <span className="whitespace-nowrap text-sm text-muted-foreground line-through tabular-nums sm:text-base">
                {formatPrice(product.comparePrice)}
              </span>
            )}
          </div>

          {/* Technically-complex products notice (PP RF 924, ZoZPP art. 18). */}
          {product.isTechnicallyComplex && (
            <div className="rounded-2xl border border-ochre/30 bg-ochre/5 p-4 text-xs leading-relaxed text-foreground/80">
              <p className="font-semibold text-foreground">
                Технически сложный товар
              </p>
              <p className="mt-1">
                Возврат надлежащего качества возможен в течение 7 дней при сохранении
                товарного вида и упаковки (ст. 26.1 ЗоЗПП). Возврат при обнаружении
                существенных недостатков — в гарантийный срок (ст. 18 ЗоЗПП). Товар
                включён в перечень ПП РФ № 924.
              </p>
            </div>
          )}

          {/* Variants */}
          {product.variants.length > 1 && (
            <div>
              <h3 className="mb-3 text-sm font-semibold">Комплектация</h3>
              <div className="flex flex-wrap gap-2">
                {product.variants.map((v, i) => (
                  <button
                    key={v.id}
                    type="button"
                    className={`rounded-full border px-4 py-2 text-sm transition ${
                      i === 0
                        ? "border-foreground bg-foreground text-background"
                        : "border-border bg-card hover:border-foreground"
                    }`}
                  >
                    {v.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* CTA / Stock notify */}
          {inStock ? (
            <div className="flex items-center gap-3 pt-2">
              <CartLineControl
                productId={product.id}
                slug={product.slug}
                name={product.name}
                brand={product.brand?.name}
                imageUrl={product.images[0]?.url}
                unitPrice={product.basePrice}
                maxStock={maxStock}
                size="lg"
                layout="stacked"
                minusBehaviorAtOne="remove"
                className="flex-1"
              />
              <WishlistToggle
                productId={product.id}
                productName={product.name}
                className="grid size-12 shrink-0 place-items-center rounded-full border border-border bg-card text-foreground shadow-none hover:scale-105 hover:bg-background hover:text-red-600"
              />
            </div>
          ) : (
            <div className="rounded-2xl border border-border bg-card p-5">
              <StockNotify productId={product.id} />
            </div>
          )}

          {/* Trust */}
          <ul className="grid gap-3 rounded-2xl border border-border bg-card p-5 text-sm">
            <li className="flex items-start gap-3">
              <Truck className="mt-0.5 size-5 text-brand" />
              <span>
                <span className="font-semibold">Доставка по Владивостоку</span>{" "}
                — за 1-2 дня курьером или СДЭК. Бесплатно от 5 000 ₽.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <Package className="mt-0.5 size-5 text-brand" />
              <span>
                <span className="font-semibold">Самовывоз</span> со склада на
                Светланской 83 — собираем за 30 минут.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 size-5 text-brand" />
              <span>
                <span className="font-semibold">
                  Гарантия {product.warranty ?? "12 месяцев"}
                </span>{" "}
                — официальный сервисный центр производителя.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <RefreshCw className="mt-0.5 size-5 text-brand" />
              <span>
                <span className="font-semibold">Возврат 14 дней</span> по ст.
                26.1 Закона «О защите прав потребителей».
              </span>
            </li>
          </ul>
        </div>
      </div>

      {/* Tabs: description / specs / reviews */}
      <section className="mt-10 md:mt-16 lg:mt-24">
        <Tabs defaultValue="description" className="w-full">
          <TabsList className="-mx-4 flex w-auto justify-start gap-1 overflow-x-auto rounded-none bg-transparent px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden group-data-horizontal/tabs:h-auto sm:mx-0 sm:flex-wrap sm:rounded-full sm:bg-secondary sm:px-1 sm:py-1">
            <TabsTrigger
              value="description"
              className="h-9 shrink-0 whitespace-nowrap rounded-full bg-secondary/60 px-4 text-xs font-medium transition-colors data-[state=active]:bg-foreground data-[state=active]:text-background sm:bg-transparent sm:text-sm sm:data-[state=active]:bg-background sm:data-[state=active]:text-foreground"
            >
              Описание
            </TabsTrigger>
            <TabsTrigger
              value="specs"
              className="h-9 shrink-0 whitespace-nowrap rounded-full bg-secondary/60 px-4 text-xs font-medium transition-colors data-[state=active]:bg-foreground data-[state=active]:text-background sm:bg-transparent sm:text-sm sm:data-[state=active]:bg-background sm:data-[state=active]:text-foreground"
            >
              Характеристики
            </TabsTrigger>
            <TabsTrigger
              value="reviews"
              className="h-9 shrink-0 whitespace-nowrap rounded-full bg-secondary/60 px-4 text-xs font-medium transition-colors data-[state=active]:bg-foreground data-[state=active]:text-background sm:bg-transparent sm:text-sm sm:data-[state=active]:bg-background sm:data-[state=active]:text-foreground"
            >
              Отзывы ({product.reviews.length})
            </TabsTrigger>
            <TabsTrigger
              value="delivery"
              className="h-9 shrink-0 whitespace-nowrap rounded-full bg-secondary/60 px-4 text-xs font-medium transition-colors data-[state=active]:bg-foreground data-[state=active]:text-background sm:bg-transparent sm:text-sm sm:data-[state=active]:bg-background sm:data-[state=active]:text-foreground"
            >
              Доставка
            </TabsTrigger>
          </TabsList>

          <TabsContent value="description" className="mt-6">
            <div className="prose max-w-3xl text-base leading-relaxed text-foreground">
              <p>{product.description ?? product.shortDesc}</p>
            </div>
          </TabsContent>

          <TabsContent value="specs" className="mt-6">
            <dl className="grid max-w-3xl divide-y divide-border rounded-2xl border border-border bg-card text-sm">
              {product.brand && (
                <Row label="Бренд" value={product.brand.name} />
              )}
              <Row label="Артикул" value={product.sku} />
              {product.countryOfOrigin && (
                <Row label="Страна-производитель" value={product.countryOfOrigin} />
              )}
              {product.warranty && (
                <Row label="Гарантия" value={product.warranty} />
              )}
              {formatWeight(product.weightGrams) && (
                <Row label="Вес" value={formatWeight(product.weightGrams)!} />
              )}
              {product.lengthMm && product.widthMm && product.heightMm && (
                <Row
                  label="Габариты"
                  value={`${product.lengthMm}×${product.widthMm}×${product.heightMm} мм`}
                />
              )}
              {product.attributes.map((a) => (
                <Row
                  key={a.attributeId}
                  label={a.attribute.name}
                  value={`${a.value?.label ?? a.textValue ?? "—"}${
                    a.attribute.unit ? ` ${a.attribute.unit}` : ""
                  }`}
                />
              ))}
            </dl>
          </TabsContent>

          <TabsContent value="reviews" className="mt-6">
            <div className="grid items-stretch gap-6 lg:grid-cols-[1fr_360px]">
              <div className="flex min-h-[180px] flex-col">
                {product.reviews.length === 0 ? (
                  <p className="m-auto text-center text-muted-foreground">
                    Отзывов пока нет. Будьте первым.
                  </p>
                ) : (
                  <ul className="grid gap-4 md:grid-cols-2">
                    {product.reviews.map((r) => (
                      <li
                        key={r.id}
                        className="rounded-2xl border border-border bg-card p-5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <span className="truncate font-semibold">
                              {r.authorName}
                            </span>
                            {r.isVerifiedBuyer && (
                              <span
                                title="Подтверждённая покупка"
                                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-success/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-success"
                              >
                                <BadgeCheck className="size-3" />
                                Покупатель
                              </span>
                            )}
                          </div>
                          <span className="shrink-0 flex items-center gap-1 text-sm text-muted-foreground">
                            <Star className="size-3.5 fill-ochre stroke-ochre" />
                            {r.rating}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {formatDate(r.createdAt)}
                        </p>
                        {r.title && (
                          <h4 className="mt-3 font-medium">{r.title}</h4>
                        )}
                        <p className="mt-2 text-sm text-muted-foreground">
                          {r.content}
                        </p>
                        {r.images && r.images.length > 0 && (
                          <ul className="mt-3 flex flex-wrap gap-2">
                            {r.images.map((img) => (
                              <li
                                key={img.id}
                                className="relative size-20 overflow-hidden rounded-xl border border-border"
                              >
                                <a
                                  href={`${process.env.S3_PUBLIC_URL}/${img.fullKey}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                >
                                  <Image
                                    src={`${process.env.S3_PUBLIC_URL}/${img.thumbKey}`}
                                    alt={`Фото к отзыву ${r.authorName}`}
                                    fill
                                    sizes="80px"
                                    className="object-cover transition hover:scale-105"
                                    unoptimized
                                  />
                                </a>
                              </li>
                            ))}
                          </ul>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <ReviewSlot
                productId={product.id}
                userId={session?.user?.id}
              />
              {/* — */}
            </div>
          </TabsContent>

          <TabsContent value="delivery" className="mt-6">
            <div className="prose max-w-3xl text-base leading-relaxed text-foreground">
              <p>
                <strong>Самовывоз во Владивостоке:</strong> ул. Светланская, 83
                и Народный пр-т, 11А — пн-пт 9:00-19:00, сб 10:00-16:00.
              </p>
              <p>
                <strong>Курьерская доставка по Владивостоку:</strong> от 390 ₽,
                бесплатно при заказе от 5 000 ₽.
              </p>
              <p>
                <strong>Доставка по Дальнему Востоку:</strong> СДЭК, ТК (Деловые
                Линии, ПЭК), Почта России — Хабаровск, Уссурийск, Находка,
                Лучегорск, Бикин. Расчёт стоимости при оформлении.
              </p>
              <p>
                <strong>Оплата:</strong> картами МИР/Visa/MasterCard через
                ЮKassa, СБП, наличными при получении, безналичный перевод для
                юрлиц.
              </p>
            </div>
          </TabsContent>
        </Tabs>
      </section>

      {/* Related — streamed in a Suspense boundary so the fold (gallery + price
          + CTA) doesn't wait for this query. */}
      <Suspense fallback={<RelatedSkeleton />}>
        <RelatedSection
          categoryId={product.categoryId}
          productId={product.id}
        />
      </Suspense>

      {/* Recently viewed */}
      <TrackView
        item={{
          id: product.id,
          slug: product.slug,
          name: product.name,
          imageUrl: product.images[0]?.url,
          basePrice: product.basePrice,
        }}
      />
      <RecentlyViewed excludeId={product.id} />

      {/* Mobile sticky CTA (Wildberries/Ozon pattern). On PDP we hide
          the bottom tab bar (see mobile-bottom-nav.tsx) so the CTA sits
          flush at bottom-0 with safe-area padding for iOS home-indicator. */}
      {inStock && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 px-4 pt-3 pb-[max(env(safe-area-inset-bottom),0.75rem)] backdrop-blur-md md:hidden">
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="font-heading text-base font-bold leading-none tabular-nums">
                {formatPrice(product.basePrice)}
              </p>
              {product.comparePrice && product.comparePrice > product.basePrice && (
                <p className="mt-1 text-xs text-muted-foreground line-through tabular-nums">
                  {formatPrice(product.comparePrice)}
                </p>
              )}
            </div>
            <CartLineControl
              productId={product.id}
              slug={product.slug}
              name={product.name}
              brand={product.brand?.name}
              imageUrl={product.images[0]?.url}
              unitPrice={product.basePrice}
              maxStock={maxStock}
              size="sm"
              minusBehaviorAtOne="remove"
            />
          </div>
        </div>
      )}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-2 px-5 py-3.5 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}

// Review-submission slot. Renders one of three states based on auth +
// purchase eligibility:
//   - guest → prompt to sign in
//   - authed but never bought → friendly hint explaining the rule
//   - authed buyer with delivered/refunded order → the actual form
async function ReviewSlot({
  productId,
  userId,
}: {
  productId: string;
  userId: string | undefined;
}) {
  if (!userId) {
    return (
      <div className="flex min-h-[180px] items-center justify-center rounded-2xl border border-dashed border-border bg-card/40 p-5 text-center text-sm text-muted-foreground">
        Войдите, чтобы оставить отзыв.
      </div>
    );
  }
  const eligible = await canUserReviewProduct(userId, productId);
  if (!eligible) {
    return (
      <div className="flex min-h-[180px] flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border bg-card/40 p-5 text-center text-sm text-muted-foreground">
        <p className="font-medium text-foreground">
          Отзыв доступен только покупателям
        </p>
        <p className="max-w-sm">
          Закажите товар — после доставки сможете оставить отзыв здесь. Так мы
          гарантируем, что все отзывы — от тех, кто реально пользовался.
        </p>
      </div>
    );
  }
  return <ReviewForm productId={productId} />;
}
