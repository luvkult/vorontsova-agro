import Link from "next/link";
import { Loader2 } from "lucide-react";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { AutoSignOut } from "@/components/auto-sign-out";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { formatDate, formatDateTime } from "@/lib/format";
import { formatPrice } from "@/lib/money";
import { ProfileEditDialog } from "./profile-edit-dialog";
import { ChangePasswordDialog } from "./change-password-dialog";
import { DeleteAccountDialog } from "./delete-account-dialog";
import { RecentlyViewed } from "@/components/recently-viewed";
import { ORDER_STATUS_LABEL } from "@/lib/enum-labels";

export const metadata = { title: "Профиль" };

export default async function AccountPage() {
  const session = await auth();
  if (!session?.user?.id) return null;

  const [user, ordersCount, totalSpent, lastOrders] = await Promise.all([
    db.user.findUnique({ where: { id: session.user.id } }),
    db.order.count({ where: { userId: session.user.id } }),
    db.order.aggregate({
      where: { userId: session.user.id, paymentStatus: "paid" },
      _sum: { total: true },
    }),
    db.order.findMany({
      where: { userId: session.user.id },
      orderBy: { createdAt: "desc" },
      take: 3,
      select: {
        id: true,
        number: true,
        status: true,
        total: true,
        createdAt: true,
      },
    }),
  ]);

  // Session refers to a deleted user: auto-sign-out after 2s with a notice.
  if (!user) {
    return (
      <>
        <AutoSignOut delayMs={2000} />
        <div className="rounded-3xl border border-dashed border-border bg-card/40 p-10 text-center">
          <Loader2 className="mx-auto size-10 animate-spin text-muted-foreground" />
          <h2 className="mt-4 font-heading text-xl font-bold">
            Сессия устарела
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Завершаем работу и выходим из аккаунта…
          </p>
        </div>
      </>
    );
  }

  return (
    <div className="space-y-8">
      <section className="rounded-3xl border border-border bg-card p-6 md:p-8">
        {/* Mobile: title on its own row, then the two pills stretched 50/50
            on a second row. Desktop (md+): both blocks are aligned on the
            same row — pills shrink to natural width on the right. */}
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between md:gap-3">
          <h2 className="font-heading text-xl font-semibold">Профиль</h2>
          <div className="grid grid-cols-2 gap-2 md:flex md:flex-row md:flex-wrap md:items-center md:gap-2">
            <ProfileEditDialog
              defaultName={user.name ?? ""}
              defaultPhone={user.phone ?? ""}
            />
            <ChangePasswordDialog />
          </div>
        </div>
        <dl className="mt-5 grid gap-4 md:grid-cols-2 md:gap-x-10">
          <Row label="Имя" value={user.name ?? "—"} />
          <Row label="Email" value={user.email} />
          <Row
            label="Телефон"
            value={user.phone ?? "Не указан"}
            valueMuted={!user.phone}
          />
          <Row label="С нами с" value={formatDate(user.createdAt)} />
        </dl>
      </section>

      <section className="grid gap-4 md:grid-cols-3">
        <Stat label="Всего заказов" value={String(ordersCount)} />
        <Stat
          label="Потрачено"
          value={formatPrice(totalSpent._sum.total ?? 0)}
        />
        <Stat
          label="Бонусные баллы"
          value={String(Math.floor((totalSpent._sum.total ?? 0) / 100 / 100))}
        />
      </section>

      <section className="rounded-3xl border border-border bg-card p-6 md:p-8">
        <div className="flex items-center justify-between">
          <h2 className="font-heading text-xl font-semibold">
            Последние заказы
          </h2>
          <Button asChild variant="outline" className="rounded-full">
            <Link href="/account/orders">Все заказы</Link>
          </Button>
        </div>
        {lastOrders.length === 0 ? (
          <p className="mt-5 text-sm text-muted-foreground">
            У вас ещё нет заказов.{" "}
            <Link
              href="/catalog"
              className="font-medium text-brand hover:underline"
            >
              Перейти к каталогу
            </Link>
          </p>
        ) : (
          <ul className="mt-5 space-y-3">
            {lastOrders.map((o) => (
              <li
                key={o.id}
                className="flex items-center justify-between gap-4 rounded-xl border border-border p-4 sm:p-5"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <Link
                    href={`/account/orders/${o.number}`}
                    className="font-mono text-sm font-semibold hover:text-brand"
                  >
                    {o.number}
                  </Link>
                  <p className="text-[11px] text-muted-foreground">
                    {formatDateTime(o.createdAt)}
                  </p>
                </div>
                <div className="shrink-0 space-y-1 text-right">
                  <p className="text-[11px] text-muted-foreground">
                    {ORDER_STATUS_LABEL[o.status]}
                  </p>
                  <p className="font-heading text-sm font-bold tabular-nums">
                    {formatPrice(o.total)}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <RecentlyViewed />

      <section className="rounded-3xl border border-destructive/30 bg-destructive/5 p-6 md:p-8">
        <h2 className="font-heading text-xl font-semibold text-destructive">
          Опасная зона
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Удалите аккаунт, если больше не планируете пользоваться магазином.
          Заказы сохранятся в обезличенном виде по требованию 54-ФЗ.
        </p>
        <div className="mt-4">
          <DeleteAccountDialog />
        </div>
      </section>
    </div>
  );
}

function Row({
  label,
  value,
  badge,
  valueMuted,
}: {
  label: string;
  value: string;
  badge?: React.ReactNode;
  valueMuted?: boolean;
}) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wider text-muted-foreground">
        {label}
      </dt>
      <dd
        className={`mt-1 flex flex-wrap items-center gap-2 font-medium ${valueMuted ? "text-muted-foreground" : ""}`}
      >
        <span>{value}</span>
        {badge}
      </dd>
      <Separator className="mt-3 md:hidden" />
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <p className="text-xs uppercase tracking-wider text-muted-foreground">
        {label}
      </p>
      {/* `text-2xl` keeps the figure prominent without dwarfing the rest of
          the page (the previous `text-3xl` looked outsized vs all the
          neighbouring text-sm/xs labels). `tabular-nums` makes amounts in
          rubles align cleanly when stats sit in a row. */}
      <p className="mt-2 font-heading text-2xl font-bold tabular-nums md:text-[26px]">
        {value}
      </p>
    </div>
  );
}
