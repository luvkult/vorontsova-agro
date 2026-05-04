import Link from "next/link";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { CatalogGrid } from "@/components/catalog/catalog-grid";
import { FilterSidebar } from "@/components/catalog/filter-sidebar";
import { MobileFiltersSheet } from "@/components/catalog/mobile-filters-sheet";
import { SortSelect } from "@/components/catalog/sort-select";
import { Reveal } from "@/components/motion/reveal";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { getAllBrands, getCatalog } from "@/lib/queries";
import { productsWord } from "@/lib/format";

export const metadata = { title: "Поиск" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function SearchPage({ searchParams }: Props) {
  const sp = await searchParams;
  const query = (Array.isArray(sp.q) ? sp.q[0] : sp.q ?? "").trim();
  const tooShort = query.length > 0 && query.length < 2;

  const sortParam = (Array.isArray(sp.sort) ? sp.sort[0] : sp.sort) as
    | "popular"
    | "price-asc"
    | "price-desc"
    | "new"
    | "rating"
    | undefined;
  const brandParam = sp.brand ? (Array.isArray(sp.brand) ? sp.brand : [sp.brand]) : [];
  const pageParam = sp.page ? Number(sp.page) : 1;
  const priceMinParam = sp.priceMin ? Number(sp.priceMin) : undefined;
  const priceMaxParam = sp.priceMax ? Number(sp.priceMax) : undefined;

  const [catalog, allBrands] = !query || tooShort
    ? [null, []]
    : await Promise.all([
        getCatalog({
          query,
          brand: brandParam,
          minPrice: Number.isFinite(priceMinParam) ? priceMinParam : undefined,
          maxPrice: Number.isFinite(priceMaxParam) ? priceMaxParam : undefined,
          sort: sortParam,
          page: pageParam,
          perPage: 24,
        }),
        getAllBrands(),
      ]);

  return (
    <div className="container-page py-8 md:py-12 lg:py-16">
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink href="/">Главная</BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>Поиск</BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <Reveal>
        <h1 className="mt-4 font-heading text-3xl font-bold tracking-tight md:text-4xl">
          Поиск
        </h1>
      </Reveal>

      <Reveal as="div" className="mt-6">
        <form action="/search" className="flex gap-2">
          <Input
            name="q"
            defaultValue={query}
            placeholder="Бензопила, мотоблок, секатор…"
            className="h-11 rounded-full"
          />
          <Button type="submit" className="h-11 rounded-full px-6">
            Найти
          </Button>
        </form>
      </Reveal>

      {!query ? (
        <p className="mt-10 text-muted-foreground">
          Введите запрос или загляните в{" "}
          <Link href="/catalog" className="text-brand hover:underline">
            каталог
          </Link>
          .
        </p>
      ) : tooShort ? (
        <p className="mt-10 text-muted-foreground">Введите минимум 2 символа.</p>
      ) : !catalog || catalog.total === 0 ? (
        <p className="mt-10 text-muted-foreground">
          По запросу <span className="font-medium text-foreground">«{query}»</span> ничего не нашлось.
          Попробуйте другую формулировку или сбросьте фильтры.
        </p>
      ) : (
        <>
          <header className="mt-6 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            <Reveal className="min-w-0">
              <p className="text-sm text-muted-foreground">
                По запросу <span className="font-medium text-foreground">«{query}»</span>{" "}
                найдено: {productsWord(catalog.total)}
              </p>
            </Reveal>
            <div className="flex w-full min-w-0 items-center gap-2 lg:w-auto">
              <MobileFiltersSheet>
                <FilterSidebar
                  brands={allBrands}
                  selectedBrands={brandParam}
                  childCategories={[]}
                  priceBounds={{ min: catalog.priceMin, max: catalog.priceMax }}
                  selectedPrice={{ min: priceMinParam, max: priceMaxParam }}
                  searchParams={sp}
                />
              </MobileFiltersSheet>
              <div className="min-w-0 flex-1 lg:flex-none">
                <SortSelect value={sortParam ?? "popular"} />
              </div>
            </div>
          </header>

          <div className="mt-6 grid gap-8 lg:grid-cols-[260px_1fr] lg:mt-8">
            <aside className="hidden lg:block">
              <FilterSidebar
                brands={allBrands}
                selectedBrands={brandParam}
                childCategories={[]}
                priceBounds={{ min: catalog.priceMin, max: catalog.priceMax }}
                selectedPrice={{ min: priceMinParam, max: priceMaxParam }}
                searchParams={sp}
              />
            </aside>

            <div className="space-y-6">
              <CatalogGrid items={catalog.items} />

              {catalog.totalPages > 1 && (
                <nav className="flex items-center justify-center gap-1">
                  {Array.from({ length: catalog.totalPages }).map((_, i) => {
                    const n = i + 1;
                    const params = new URLSearchParams();
                    for (const [k, v] of Object.entries(sp)) {
                      if (Array.isArray(v)) v.forEach((vv) => params.append(k, vv));
                      else if (v !== undefined) params.set(k, v);
                    }
                    params.set("page", String(n));
                    const isActive = n === catalog.page;
                    return (
                      <Link
                        key={n}
                        href={`?${params.toString()}`}
                        className={`grid size-10 place-items-center rounded-full text-sm font-medium ${
                          isActive
                            ? "bg-foreground text-background"
                            : "border border-border hover:bg-secondary"
                        }`}
                      >
                        {n}
                      </Link>
                    );
                  })}
                </nav>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
