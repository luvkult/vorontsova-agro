import { notFound } from "next/navigation";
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
import { db } from "@/lib/db";
import { getAllBrands, getCatalog, getCategoryBySlug } from "@/lib/queries";
import { productsWord } from "@/lib/format";

type CatalogPageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: CatalogPageProps) {
  const { slug } = await params;
  const cat = await getCategoryBySlug(slug);
  if (!cat) return { title: "Категория не найдена" };
  return {
    title: cat.metaTitle ?? `${cat.name} — купить во Владивостоке`,
    description: cat.metaDescription ?? cat.description ?? undefined,
  };
}

export default async function CatalogCategoryPage({
  params,
  searchParams,
}: CatalogPageProps) {
  const { slug } = await params;
  const sp = await searchParams;

  const sortParam = (Array.isArray(sp.sort) ? sp.sort[0] : sp.sort) as
    | "popular"
    | "price-asc"
    | "price-desc"
    | "new"
    | "rating"
    | undefined;
  const brandParam = sp.brand
    ? Array.isArray(sp.brand)
      ? sp.brand
      : [sp.brand]
    : [];
  const pageParam = sp.page ? Number(sp.page) : 1;

  const priceMinParam = sp.priceMin ? Number(sp.priceMin) : undefined;
  const priceMaxParam = sp.priceMax ? Number(sp.priceMax) : undefined;
  const queryParam = (Array.isArray(sp.q) ? sp.q[0] : sp.q ?? "").trim();

  const [catalog, allBrands] = await Promise.all([
    getCatalog({
      categorySlug: slug,
      query: queryParam.length >= 2 ? queryParam : undefined,
      brand: brandParam,
      minPrice: Number.isFinite(priceMinParam) ? priceMinParam : undefined,
      maxPrice: Number.isFinite(priceMaxParam) ? priceMaxParam : undefined,
      sort: sortParam,
      page: pageParam,
      perPage: 24,
    }),
    getAllBrands(),
  ]);

  if (!catalog.category) notFound();

  // Fetch sibling info in parallel — root categories need their child list
  // for the filter sidebar, child categories need their parent for breadcrumbs.
  const [childCats, parentName] = await Promise.all([
    catalog.category.parentId
      ? Promise.resolve([])
      : db.category.findMany({
          where: { parentId: catalog.category.id, isActive: true },
          orderBy: { sortOrder: "asc" },
          include: { _count: { select: { products: true } } },
        }),
    catalog.category.parentId
      ? db.category.findUnique({
          where: { id: catalog.category.parentId },
          select: { name: true, slug: true },
        })
      : Promise.resolve(null),
  ]);

  return (
    <div className="container-page py-8 md:py-12 lg:py-16">
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink href="/">Главная</BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbLink href="/catalog">Каталог</BreadcrumbLink>
          </BreadcrumbItem>
          {parentName && (
            <>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbLink href={`/catalog/${parentName.slug}`}>
                  {parentName.name}
                </BreadcrumbLink>
              </BreadcrumbItem>
            </>
          )}
          <BreadcrumbSeparator />
          <BreadcrumbItem>{catalog.category.name}</BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <header className="mt-4 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <Reveal className="min-w-0">
          <h1 className="font-heading text-3xl font-bold tracking-tight md:text-4xl">
            {catalog.category.name}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Найдено: {productsWord(catalog.total)}
            {queryParam && (
              <>
                {" "}по запросу{" "}
                <span className="font-medium text-foreground">«{queryParam}»</span>
              </>
            )}
          </p>
        </Reveal>
        <div className="flex w-full min-w-0 items-center gap-2 lg:w-auto">
          <MobileFiltersSheet>
            <FilterSidebar
              brands={allBrands}
              selectedBrands={brandParam}
              childCategories={childCats}
              parentSlug={catalog.category.parentId ? slug : undefined}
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

      <form action={`/catalog/${slug}`} className="mt-4 flex gap-2">
        <input
          name="q"
          defaultValue={queryParam}
          placeholder={`Поиск в категории «${catalog.category.name}»…`}
          className="h-10 w-full min-w-0 flex-1 rounded-full border border-border bg-background px-4 text-sm outline-none focus:ring-2 focus:ring-brand/30"
        />
        <button
          type="submit"
          className="h-10 shrink-0 rounded-full bg-foreground px-5 text-sm font-medium text-background hover:bg-foreground/90"
        >
          Найти
        </button>
      </form>

      <div className="mt-6 grid gap-8 lg:grid-cols-[260px_1fr] lg:mt-8">
        <aside className="hidden lg:block">
          <FilterSidebar
            brands={allBrands}
            selectedBrands={brandParam}
            childCategories={childCats}
            parentSlug={catalog.category.parentId ? slug : undefined}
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
    </div>
  );
}
