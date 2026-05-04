import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { Reveal } from "@/components/motion/reveal";
import { getRootCategories } from "@/lib/queries";
import { CategoriesGrid } from "./categories-grid";

export const metadata = {
  title: "Каталог товаров",
  description:
    "Каталог садового и сельхозинструмента, силовой техники, удобрений и СИЗ. Доставка по Дальнему Востоку.",
};

export default async function CatalogIndexPage() {
  const enriched = (await getRootCategories()).slice(0, 9);

  return (
    <div className="container-page py-8 md:py-12 lg:py-16">
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink href="/">Главная</BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>Каталог</BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <Reveal>
        <h1 className="mt-4 font-heading text-3xl font-bold tracking-tight md:text-5xl">
          Каталог товаров
        </h1>
        <p className="mt-3 max-w-2xl text-base text-muted-foreground">
          9 разделов · 67 товаров · бренды Husqvarna, Stihl, Makita, Patriot,
          Калибр, Зубр, Fiskars и других мировых производителей.
        </p>
      </Reveal>

      <CategoriesGrid
        items={enriched.map((c) => ({
          id: c.id,
          slug: c.slug,
          name: c.name,
          description: c.description,
          productsCount: c.productsCount,
          children: c.children.map((ch) => ({
            id: ch.id,
            slug: ch.slug,
            name: ch.name,
          })),
        }))}
      />
    </div>
  );
}
