import Image from "next/image";
import Link from "next/link";
import { Plus } from "lucide-react";
import { db } from "@/lib/db";
import { formatPrice } from "@/lib/money";
import { requireAdmin } from "@/lib/admin-guard";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Админ · Товары" };

const PAGE_SIZE = 50;

type Props = { searchParams: Promise<{ page?: string }> };

export default async function AdminProductsPage({ searchParams }: Props) {
  await requireAdmin();
  const { page: pageRaw } = await searchParams;
  const page = Math.max(1, Number(pageRaw) || 1);
  const [products, total] = await Promise.all([
    db.product.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        category: { select: { name: true } },
        brand: { select: { name: true } },
        images: { where: { isPrimary: true }, take: 1 },
        variants: { select: { stock: true } },
      },
      take: PAGE_SIZE,
      skip: (page - 1) * PAGE_SIZE,
    }),
    db.product.count(),
  ]);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-3xl font-bold tracking-tight md:text-4xl">
            Товары
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Всего: {total} · страница {page} из {totalPages}
          </p>
        </div>
        <Button
          asChild
          className="rounded-full bg-foreground text-background hover:bg-foreground/85"
        >
          <Link href="/admin/products/new">
            <Plus className="size-4" />
            Новый товар
          </Link>
        </Button>
      </div>

      <div className="overflow-x-auto rounded-3xl border border-border bg-card">
        <table className="w-full text-sm">
          <thead className="text-xs uppercase tracking-wider text-muted-foreground">
            <tr className="border-b border-border">
              <th className="px-5 py-3 text-left">Товар</th>
              <th className="px-5 py-3 text-left">Категория</th>
              <th className="px-5 py-3 text-left">Бренд</th>
              <th className="px-5 py-3 text-right">Цена</th>
              <th className="px-5 py-3 text-right">Остаток</th>
              <th className="px-5 py-3 text-left">Статус</th>
              <th className="px-5 py-3 text-right"></th>
            </tr>
          </thead>
          <tbody>
            {products.map((p) => {
              const stock = p.variants.reduce((s, v) => s + v.stock, 0);
              return (
                <tr
                  key={p.id}
                  className="border-b border-border last:border-b-0 hover:bg-secondary/30"
                >
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-3">
                      <div className="relative size-10 shrink-0 overflow-hidden rounded-md bg-secondary/40">
                        {p.images[0] && (
                          <Image
                            src={p.images[0].url}
                            alt={p.name}
                            fill
                            sizes="40px"
                            className="object-cover"
                          />
                        )}
                      </div>
                      <div>
                        <Link
                          href={`/p/${p.slug}`}
                          className="line-clamp-1 font-medium hover:text-brand"
                          target="_blank"
                        >
                          {p.name}
                        </Link>
                        <p className="font-mono text-xs text-muted-foreground">
                          {p.sku}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-3 text-muted-foreground">
                    {p.category.name}
                  </td>
                  <td className="px-5 py-3 text-muted-foreground">
                    {p.brand?.name ?? "—"}
                  </td>
                  <td className="px-5 py-3 text-right font-medium">
                    {formatPrice(p.basePrice)}
                  </td>
                  <td className="px-5 py-3 text-right">
                    <span
                      className={
                        stock === 0
                          ? "text-destructive"
                          : stock < 5
                            ? "text-warning"
                            : ""
                      }
                    >
                      {stock}
                    </span>
                  </td>
                  <td className="px-5 py-3">
                    {p.isActive ? (
                      <span className="rounded-full bg-success/15 px-2.5 py-1 text-xs text-success">
                        активен
                      </span>
                    ) : (
                      <span className="rounded-full bg-muted px-2.5 py-1 text-xs">
                        отключён
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-3 text-right">
                    <Link
                      href={`/admin/products/${p.id}`}
                      className="text-xs font-medium text-brand hover:underline"
                    >
                      Изменить →
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {totalPages > 1 && (
        <nav className="flex items-center justify-end gap-1.5 text-sm">
          {page > 1 && (
            <Link
              href={`?page=${page - 1}`}
              className="rounded-full border border-border px-3 py-1.5 hover:bg-secondary"
            >
              ← Назад
            </Link>
          )}
          <span className="text-muted-foreground">
            {page} / {totalPages}
          </span>
          {page < totalPages && (
            <Link
              href={`?page=${page + 1}`}
              className="rounded-full border border-border px-3 py-1.5 hover:bg-secondary"
            >
              Вперёд →
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}
