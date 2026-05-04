import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { requireAdmin } from "@/lib/admin-guard";
import { USER_ROLE_LABEL } from "@/lib/enum-labels";
import { getSuperAdminEmail, isCurrentUserSuperAdmin } from "@/lib/super-admin";
import { RoleSelect } from "./role-select";

export const metadata = { title: "Админ · Пользователи" };

const PAGE_SIZE = 50;

type Props = { searchParams: Promise<{ page?: string }> };

export default async function AdminUsersPage({ searchParams }: Props) {
  await requireAdmin();
  const { page: pageRaw } = await searchParams;
  const page = Math.max(1, Number(pageRaw) || 1);
  const [users, total, superAdmin] = await Promise.all([
    db.user.findMany({
      orderBy: { createdAt: "desc" },
      include: { _count: { select: { orders: true } } },
      take: PAGE_SIZE,
      skip: (page - 1) * PAGE_SIZE,
    }),
    db.user.count(),
    isCurrentUserSuperAdmin(),
  ]);
  const superEmail = getSuperAdminEmail();
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-heading text-3xl font-bold tracking-tight md:text-4xl">
            Пользователи
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Всего: {total} · страница {page} из {totalPages}
          </p>
        </div>
        {superAdmin ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-ochre/30 bg-ochre/10 px-3 py-1 text-xs text-ochre">
            <ShieldCheck className="size-3.5" />
            Главный администратор — управляет ролями
          </span>
        ) : (
          <span className="text-xs text-muted-foreground">
            Изменение ролей доступно только главному администратору.
          </span>
        )}
      </header>
      <div className="overflow-hidden rounded-3xl border border-border bg-card">
        <table className="w-full text-sm">
          <thead className="text-xs uppercase tracking-wider text-muted-foreground">
            <tr className="border-b border-border">
              <th className="px-5 py-3 text-left">Имя</th>
              <th className="px-5 py-3 text-left">Email</th>
              <th className="px-5 py-3 text-left">Роль</th>
              <th className="px-5 py-3 text-right">Заказов</th>
              <th className="px-5 py-3 text-right">Регистрация</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => {
              const isSuper = u.email.toLowerCase() === superEmail;
              return (
                <tr
                  key={u.id}
                  className="border-b border-border last:border-b-0"
                >
                  <td className="px-5 py-3 font-medium">
                    {u.name ?? "—"}
                    {isSuper && (
                      <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-ochre/10 px-2 py-0.5 text-[10px] text-ochre">
                        <ShieldCheck className="size-3" />
                        Главный
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-3 text-muted-foreground">{u.email}</td>
                  <td className="px-5 py-3">
                    {superAdmin && !isSuper ? (
                      <RoleSelect userId={u.id} currentRole={u.role} />
                    ) : (
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs ${
                          u.role === "ADMIN"
                            ? "bg-ochre/15 text-ochre"
                            : u.role === "STAFF"
                              ? "bg-brand/15 text-brand"
                              : "bg-secondary text-foreground"
                        }`}
                      >
                        {USER_ROLE_LABEL[u.role]}
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-3 text-right">{u._count.orders}</td>
                  <td className="px-5 py-3 text-right text-xs text-muted-foreground">
                    {formatDateTime(u.createdAt)}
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
