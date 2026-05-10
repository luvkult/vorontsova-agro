import Link from "next/link";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { CatalogGrid } from "@/components/catalog/catalog-grid";
import { SortSelect } from "@/components/catalog/sort-select";
import { Reveal } from "@/components/motion/reveal";
import { getCatalog } from "@/lib/queries";
import { productsWord } from "@/lib/format";

export const metadata = {
  title: "Скидки и акции",
  description:
    "Товары со скидкой: садовый инструмент, силовая техника, удобрения по сниженной цене во Владивостоке.",
};

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function SalePage({ searchParams }: Props) {
  const sp = await searchParams;
  const sortParam = (Array.isArray(sp.sort) ? sp.sort[0] : sp.sort) as
    | "popular"
    | "price-asc"
    | "price-desc"
    | "new"
    | "rating"
    | undefined;
  const pageParam = sp.page ? Number(sp.page) : 1;

  const catalog = await getCatalog({
    onSale: true,
    sort: sortParam,
    page: pageParam,
    perPage: 24,
  });

  return (
    <div className="container-page py-8 md:py-12 lg:py-16">
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink href="/">Главная</BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>Скидки</BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <header className="mt-4 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <Reveal className="min-w-0">
          <h1 className="font-heading text-3xl font-bold tracking-tight md:text-4xl">
            Скидки
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Найдено: {productsWord(catalog.total)}
          </p>
        </Reveal>
        <div className="min-w-0 lg:w-auto">
          <SortSelect value={sortParam ?? "popular"} />
        </div>
      </header>

      <div className="mt-6 space-y-6 lg:mt-8">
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
  );
}
