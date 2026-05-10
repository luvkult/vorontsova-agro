import Link from "next/link";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { CatalogGrid } from "@/components/catalog/catalog-grid";
import { Reveal } from "@/components/motion/reveal";
import { getCatalog } from "@/lib/queries";
import { productsWord } from "@/lib/format";

export const metadata = {
  title: "Новинки",
  description: "Свежие поступления: садовый инструмент, удобрения, СИЗ и техника во Владивостоке.",
};

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function NewArrivalsPage({ searchParams }: Props) {
  const sp = await searchParams;
  const pageParam = sp.page ? Number(sp.page) : 1;

  const catalog = await getCatalog({
    sort: "new",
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
          <BreadcrumbItem>Новинки</BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <header className="mt-4">
        <Reveal>
          <h1 className="font-heading text-3xl font-bold tracking-tight md:text-4xl">
            Новинки
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Найдено: {productsWord(catalog.total)} · самые свежие поступления
          </p>
        </Reveal>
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
