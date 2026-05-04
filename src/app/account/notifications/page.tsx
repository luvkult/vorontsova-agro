import Link from "next/link";
import { Inbox } from "lucide-react";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { NotificationsList } from "./notifications-list";
import { MarkAllReadButton } from "./mark-all-read-button";
import { ClearAllNotificationsButton } from "./clear-all-button";

export const metadata = { title: "Уведомления" };

export default async function NotificationsPage() {
  const session = await auth();
  if (!session?.user?.id) return null;

  const [items, unread] = await Promise.all([
    db.notification.findMany({
      where: { userId: session.user.id },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    db.notification.count({ where: { userId: session.user.id, read: false } }),
  ]);

  return (
    <section>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h2 className="font-heading text-xl font-semibold">Уведомления</h2>
          {items.length > 0 && (
            <p className="mt-1 text-sm text-muted-foreground">
              {unread > 0
                ? `${unread} непрочитанных из ${items.length}`
                : `Всего: ${items.length}`}
              <span className="ml-1 text-muted-foreground/70">
                · храним последние 30
              </span>
            </p>
          )}
        </div>
        {items.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {unread > 0 && <MarkAllReadButton />}
            <ClearAllNotificationsButton count={items.length} />
          </div>
        )}
      </div>

      {items.length === 0 ? (
        <div className="mt-6 flex flex-col items-center rounded-3xl border border-dashed border-border bg-card/40 p-12 text-center">
          <Inbox className="size-12 text-muted-foreground/60" />
          <p className="mt-4 font-heading text-lg font-semibold">
            Уведомлений пока нет
          </p>
          <p className="mt-2 max-w-sm text-sm text-muted-foreground">
            Здесь появятся сообщения о статусе заказов, скидках на товары из
            избранного и важных событиях с аккаунтом.
          </p>
          <Link
            href="/catalog"
            className="mt-6 inline-flex h-11 items-center rounded-full bg-foreground px-6 text-sm font-semibold text-background hover:bg-foreground/85"
          >
            Открыть каталог
          </Link>
        </div>
      ) : (
        <div className="mt-5">
          <NotificationsList items={items} />
        </div>
      )}
    </section>
  );
}
