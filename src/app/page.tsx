import Image from "next/image";
import Link from "next/link";
import {
  ArrowUpRight,
  PackageCheck,
  ShieldCheck,
  Sprout,
  Truck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProductCard } from "@/components/product-card";
import { Reveal, RevealStagger, RevealItem } from "@/components/motion/reveal";
import { AnimatedCounter } from "@/components/motion/animated-counter";
import { Hero3DLoader as Hero3D } from "@/components/hero/hero-3d-loader";
import { HeroSparklesLoader as HeroSparkles } from "@/components/hero/hero-sparkles-loader";
import {
  getHitProducts,
  getNewProducts,
  getRootCategories,
} from "@/lib/queries";
import { productsWord } from "@/lib/format";

export const revalidate = 3600;

export default async function HomePage() {
  const [hits, news, categories] = await Promise.all([
    getHitProducts(4),
    getNewProducts(4),
    getRootCategories(),
  ]);

  return (
    <>
      <section className="relative flex items-center overflow-hidden bg-brand bg-brand-aurora text-brand-foreground md:h-[calc(100svh-10rem)] md:min-h-[520px] md:max-h-[720px]">
        <HeroSparkles />
        <div className="container-page relative grid w-full gap-8 py-12 md:grid-cols-12 md:items-center md:gap-14 md:py-12 lg:gap-24">
          <div className="md:col-span-7 lg:col-span-6">
            <span className="text-xs font-semibold uppercase tracking-[0.18em] text-white">
              Сад · Огород · Стройка
            </span>
            <h1 className="mt-5 font-heading font-bold leading-[1.08] tracking-tight text-balance hyphens-auto break-words text-[length:var(--text-hero)] sm:hyphens-none sm:break-normal md:mt-6">
              Садовый и сельхозинструмент с доставкой по ДВ
            </h1>
            <p className="mt-5 max-w-xl break-words text-sm leading-relaxed text-brand-foreground/80 md:mt-6 md:text-base">
              Мотоблоки, культиваторы, теплицы, секаторы, удобрения и СИЗ.
              Привезём за 1–2 дня по Владивостоку и Хабаровску — или
              заберёте сами в 33 пунктах выдачи на Дальнем Востоке.
              Гарантия производителя, чек по 54-ФЗ, оплата картой и при
              получении.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3 md:mt-8">
              <Button
                asChild
                size="lg"
                className="group/cta relative isolate overflow-hidden h-12 md:h-11 rounded-full bg-ochre px-6 text-ochre-foreground transition-colors before:pointer-events-none before:absolute before:inset-0 before:rounded-full before:bg-background before:opacity-0 before:transition-opacity before:duration-200 hover:text-foreground hover:before:opacity-100"
              >
                <Link href="/catalog">
                  <span className="relative z-[1] inline-flex items-center gap-2">
                    Открыть каталог
                    <ArrowUpRight className="size-4" />
                  </span>
                </Link>
              </Button>
              <Button
                asChild
                variant="outline"
                size="lg"
                className="h-12 md:h-11 rounded-full border-brand-foreground/25 bg-transparent px-6 text-brand-foreground hover:bg-brand-foreground/10 hover:text-brand-foreground"
              >
                <Link href="/sale">Скидки до 30%</Link>
              </Button>
            </div>
          </div>

          {/* 3D scene only on md+ — heavy WebGL has no value on phones, hides per
              responsive guidelines (Apple/Stripe pattern). */}
          <div className="relative hidden md:col-span-5 lg:col-span-6 md:block md:h-[clamp(280px,60vh,440px)]">
            <Hero3D />
            <span className="pointer-events-none absolute bottom-3 right-3 rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-medium uppercase tracking-wider text-white/80 backdrop-blur-sm">
              Зажми и тяни
            </span>
          </div>
        </div>
      </section>

      <section className="border-y border-border bg-brand-muted text-brand-foreground">
        <RevealStagger className="container-page grid grid-cols-2 gap-4 py-5 md:grid-cols-4 md:gap-6 md:py-6">
          <RevealItem className="text-center">
            <dt className="text-xs uppercase tracking-wider text-brand-foreground/60">
              Бренды
            </dt>
            <dd className="font-heading text-xl font-bold md:text-2xl">
              <AnimatedCounter to={15} suffix="+" />
            </dd>
          </RevealItem>
          <RevealItem className="text-center">
            <dt className="text-xs uppercase tracking-wider text-brand-foreground/60">
              Товаров
            </dt>
            <dd className="font-heading text-xl font-bold md:text-2xl">
              <AnimatedCounter to={2500} suffix="+" />
            </dd>
          </RevealItem>
          <RevealItem className="text-center">
            <dt className="text-xs uppercase tracking-wider text-brand-foreground/60">
              Регионов
            </dt>
            <dd className="font-heading text-xl font-bold md:text-2xl">
              <AnimatedCounter to={8} />
            </dd>
          </RevealItem>
          <RevealItem className="text-center">
            <dt className="text-xs uppercase tracking-wider text-brand-foreground/60">
              На рынке
            </dt>
            <dd className="font-heading text-xl font-bold md:text-2xl">
              <AnimatedCounter to={4} suffix=" года" />
            </dd>
          </RevealItem>
        </RevealStagger>
      </section>

      {/* TRUST */}
      <section className="border-b border-border bg-card">
        <RevealStagger className="container-page grid gap-6 py-8 md:grid-cols-2 md:py-10 lg:grid-cols-4 lg:py-12">
          {[
            {
              icon: Truck,
              title: "Доставка по всему ДВ",
              text: "Приморье, Хабаровский край, Амурская область. От 1 дня.",
            },
            {
              icon: ShieldCheck,
              title: "Официальная гарантия",
              text: "От 12 до 36 месяцев — напрямую от производителей.",
            },
            {
              icon: PackageCheck,
              title: "33 пункта самовывоза",
              text: "Владивосток, Уссурийск, Находка, Лучегорск, Хабаровск и другие.",
            },
            {
              icon: Sprout,
              title: "Подбор и консультация",
              text: "Эксперт по агротехнике поможет с выбором по телефону.",
            },
          ].map(({ icon: Icon, title, text }) => (
            <RevealItem key={title} className="flex items-start gap-4">
              <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand">
                <Icon className="size-5" />
              </div>
              <div>
                <h3 className="font-heading text-sm font-semibold">{title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{text}</p>
              </div>
            </RevealItem>
          ))}
        </RevealStagger>
      </section>

      {/* CATEGORIES */}
      <section className="container-page py-10 md:py-14 lg:py-20">
        <Reveal className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <span className="heading-eyebrow">Каталог</span>
            <h2 className="mt-2 font-heading text-3xl font-bold tracking-tight md:text-4xl">
              Категории товаров
            </h2>
          </div>
          <Link
            href="/catalog"
            className="inline-flex h-11 items-center gap-1.5 text-sm font-medium text-brand hover:underline"
          >
            Все категории
            <ArrowUpRight className="size-4" />
          </Link>
        </Reveal>

        {/* 1 featured 2x2 + 8 regular cells; lg row height locked so cards fit on screen. */}
        <Reveal className="mt-8 grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-4 lg:auto-rows-[170px]">
          {categories.slice(0, 9).map((cat, i) => {
            const isFeatured = i === 0;
            return (
              <Link
                key={cat.id}
                href={`/catalog/${cat.slug}`}
                className={`group relative isolate flex flex-col justify-between overflow-hidden rounded-2xl border border-border text-white transition hover:-translate-y-0.5 hover:shadow-xl ${
                  isFeatured
                    ? "col-span-2 row-span-2 aspect-[4/3] lg:aspect-auto"
                    : "aspect-[4/3] lg:aspect-auto"
                }`}
              >
                {/* The featured card used a second autoplay video. Two
                    competing autoplay videos above the fold blew up LCP. The
                    same poster image is now used as a static featured tile;
                    the CTA banner further down keeps the video. */}
                <Image
                  src={cat.imageUrl ?? "/products/default.jpg"}
                  alt={cat.name}
                  fill
                  priority={isFeatured}
                  sizes={
                    isFeatured
                      ? "(min-width: 1024px) 50vw, 100vw"
                      : "(min-width: 1024px) 25vw, 50vw"
                  }
                  className="-z-10 object-cover transition-transform duration-700 group-hover:scale-[1.05]"
                />

                <div className="absolute inset-0 -z-[5] bg-gradient-to-t from-black/85 via-black/40 to-black/15" />
                <div className="absolute inset-0 -z-[5] bg-gradient-to-br from-brand/30 via-transparent to-transparent" />

                <div
                  className={`flex items-start justify-between gap-2 ${
                    isFeatured ? "p-5 md:p-6" : "p-3 md:p-4"
                  }`}
                >
                  <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-white backdrop-blur-sm">
                    {productsWord(cat.productsCount)}
                  </span>
                  <span
                    className={`grid shrink-0 place-items-center rounded-full bg-white/15 text-white opacity-80 backdrop-blur-sm transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:bg-ochre group-hover:text-ochre-foreground group-hover:opacity-100 ${
                      isFeatured ? "size-10" : "size-7"
                    }`}
                  >
                    <ArrowUpRight
                      className={isFeatured ? "size-5" : "size-3.5"}
                    />
                  </span>
                </div>

                <h3
                  className={`hyphens-auto break-words font-heading font-bold leading-tight drop-shadow-[0_2px_8px_rgba(0,0,0,0.6)] ${
                    isFeatured
                      ? "px-5 pb-5 text-2xl md:px-6 md:pb-6 md:text-4xl lg:text-5xl"
                      : "px-3 pb-3 text-sm md:px-4 md:pb-4 md:text-base lg:text-lg"
                  }`}
                >
                  {cat.name}
                </h3>
              </Link>
            );
          })}
        </Reveal>
      </section>

      {/* HITS */}
      {hits.length > 0 && (
        <section className="container-page py-10 md:py-14 lg:py-20">
          <Reveal className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <span className="heading-eyebrow">Хиты продаж</span>
              <h2 className="mt-2 font-heading text-3xl font-bold tracking-tight md:text-4xl">
                Самое популярное
              </h2>
            </div>
            <Link
              href="/catalog?sort=popular"
              className="inline-flex h-11 items-center gap-1.5 text-sm font-medium text-brand hover:underline"
            >
              Все хиты
              <ArrowUpRight className="size-4" />
            </Link>
          </Reveal>

          <Reveal className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-5 lg:grid-cols-4">
            {hits.map((p) => (
              <ProductCard
                key={p.id}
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
            ))}
          </Reveal>
        </section>
      )}

      <section className="container-page py-10 md:py-14 lg:py-20">
        <Reveal className="relative overflow-hidden rounded-3xl px-6 py-12 text-white sm:px-8 sm:py-16 md:px-14 md:py-20 lg:py-24">
          {/* `preload="metadata"` keeps the byte budget down — only enough
              data for `poster` + first frame ships before the video scrolls
              into view. Without it browsers fetch the whole MP4 alongside the
              LCP image, doubling the home-page bandwidth bill. */}
          <video
            autoPlay
            loop
            muted
            playsInline
            preload="metadata"
            className="absolute inset-0 size-full object-cover"
            poster="/products/motoblok.jpg"
          >
            <source src="/videos/cta-bg.mp4" type="video/mp4" />
          </video>

          <div className="absolute inset-0 bg-gradient-to-r from-brand/95 via-brand/80 to-brand/40" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/20" />

          <div className="relative z-10 grid items-center gap-8 md:grid-cols-12">
            <div className="md:col-span-8">
              <span className="heading-eyebrow text-gold-gradient">
                Сезон 2026
              </span>
              <h2 className="mt-3 font-heading text-3xl font-bold leading-tight tracking-tight md:text-4xl lg:text-5xl">
                Подготовка к посевной — скидка{" "}
                <span className="text-gold-gradient">10%</span> по промокоду{" "}
                <span className="font-mono text-gold-gradient">WELCOME10</span>
              </h2>
              <p className="mt-4 max-w-2xl text-base leading-relaxed text-white/90 md:text-lg">
                Применяется к заказам от 5 000 ₽. Максимальная скидка — 3 000 ₽.
                Действует до конца апреля 2026 года.
              </p>
            </div>
            <div className="md:col-span-4 md:text-right">
              <Button
                asChild
                size="lg"
                className="relative isolate overflow-hidden h-12 rounded-full bg-ochre px-8 text-ochre-foreground shadow-lg shadow-black/20 transition-colors before:pointer-events-none before:absolute before:inset-0 before:rounded-full before:bg-background before:opacity-0 before:transition-opacity before:duration-200 hover:text-foreground hover:before:opacity-100"
              >
                <Link href="/catalog">
                  <span className="relative z-[1]">К каталогу</span>
                </Link>
              </Button>
            </div>
          </div>
        </Reveal>
      </section>

      {/* NEW */}
      {news.length > 0 && (
        <section className="container-page py-10 md:py-14 lg:py-20">
          <Reveal className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <span className="heading-eyebrow">Новинки</span>
              <h2 className="mt-2 font-heading text-3xl font-bold tracking-tight md:text-4xl">
                Только что в продаже
              </h2>
            </div>
            <Link
              href="/catalog?sort=new"
              className="inline-flex h-11 items-center gap-1.5 text-sm font-medium text-brand hover:underline"
            >
              Все новинки
              <ArrowUpRight className="size-4" />
            </Link>
          </Reveal>

          <Reveal className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-5 lg:grid-cols-4">
            {news.map((p) => (
              <ProductCard
                key={p.id}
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
            ))}
          </Reveal>
        </section>
      )}

      {/* About card */}
      <section className="container-page py-10 md:py-14 lg:py-20">
        <Reveal className="grid items-center gap-8 rounded-3xl border border-border bg-card p-6 sm:p-8 md:grid-cols-12 md:gap-10 md:p-10 lg:p-12">
          <div className="md:col-span-7">
            <span className="heading-eyebrow">О магазине</span>
            <h2 className="mt-3 font-heading text-2xl font-bold leading-tight tracking-tight text-balance hyphens-auto break-words sm:text-3xl md:text-4xl">
              Поставляем качественную технику по всему Дальнему Востоку с 2022 года
            </h2>
            <p className="mt-4 max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
              Воронцова Агро — официальный магазин ИП Воронцовой М.С. (ИНН
              252600398698, ОГРНИП 322253600068087). Базируемся во Владивостоке,
              склады и пункты выдачи в Уссурийске, Находке, Лучегорске и
              Хабаровске. Специализация — садовый и сельхозинструмент, силовая
              техника, СЗР. Работаем с прямыми поставщиками через связанную
              оптовую структуру ООО «АВЕРС-К».
            </p>
            <Button
              asChild
              variant="outline"
              size="lg"
              className="mt-6 h-11 rounded-full border-foreground bg-transparent px-6 hover:bg-foreground hover:text-background"
            >
              <Link href="/about">Подробнее</Link>
            </Button>
          </div>
          <div className="md:col-span-5">
            <dl className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl border border-border bg-background/40 p-4 sm:p-5">
                <dt className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  Опыт
                </dt>
                <dd className="mt-2 font-heading text-2xl font-bold leading-tight tabular-nums sm:text-3xl md:text-4xl">
                  <AnimatedCounter to={4} suffix=" года" />
                </dd>
                <p className="mt-2 text-sm text-muted-foreground">на рынке</p>
              </div>
              <div className="rounded-2xl border border-border bg-background/40 p-4 sm:p-5">
                <dt className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  Заказов
                </dt>
                <dd className="mt-2 font-heading text-2xl font-bold leading-tight tabular-nums sm:text-3xl md:text-4xl">
                  <AnimatedCounter to={12000} suffix="+" />
                </dd>
                <p className="mt-2 text-sm text-muted-foreground">с 2022 г.</p>
              </div>
              <div className="rounded-2xl border border-border bg-background/40 p-4 sm:p-5">
                <dt className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  Складов
                </dt>
                <dd className="mt-2 font-heading text-2xl font-bold leading-tight tabular-nums sm:text-3xl md:text-4xl">
                  <AnimatedCounter to={6} />
                </dd>
                <p className="mt-2 text-sm text-muted-foreground">по ДВ</p>
              </div>
              <div className="rounded-2xl border border-border bg-background/40 p-4 sm:p-5">
                <dt className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  Брендов
                </dt>
                <dd className="mt-2 font-heading text-2xl font-bold leading-tight tabular-nums sm:text-3xl md:text-4xl">
                  <AnimatedCounter to={15} />
                </dd>
                <p className="mt-2 text-sm text-muted-foreground">партнёров</p>
              </div>
            </dl>
          </div>
        </Reveal>
      </section>
    </>
  );
}
