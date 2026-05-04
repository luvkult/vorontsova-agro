import Link from "next/link";
import { redirect } from "next/navigation";
import { Inbox, MessageCircle, ChevronRight } from "lucide-react";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { Button } from "@/components/ui/button";

const STATUS_LABEL = {
  OPEN: "Ждёт ответа",
  PENDING: "В работе",
  RESOLVED: "Решён",
  CLOSED: "Закрыт",
} as const;

const STATUS_TONE = {
  OPEN: "bg-amber-100 text-amber-900",
  PENDING: "bg-blue-100 text-blue-900",
  RESOLVED: "bg-emerald-100 text-emerald-900",
  CLOSED: "bg-zinc-200 text-zinc-700",
} as const;

export default async function AccountSupportPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/sign-in?next=/account/support");

  const tickets = await db.supportTicket.findMany({
    where: { userId: session.user.id },
    orderBy: { lastMessageAt: "desc" },
    include: { _count: { select: { messages: true } } },
    take: 50,
  });

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-bold">Обращения в поддержку</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Все ваши вопросы и ответы менеджера в одном месте.
          </p>
        </div>
      </div>

      {tickets.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-border p-10 text-center">
          <Inbox className="size-10 text-muted-foreground/60" />
          <p className="text-sm text-muted-foreground">
            Пока нет обращений. Откройте чат внизу справа — менеджер ответит в течение нескольких минут.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-border rounded-2xl border border-border bg-card">
          {tickets.map((t) => (
            <li key={t.id}>
              <Link
                href={`/account/support/${t.id}`}
                className="flex items-start gap-3 px-4 py-3 transition hover:bg-secondary/50"
              >
                <div className="grid size-9 shrink-0 place-items-center rounded-full bg-secondary text-foreground">
                  <MessageCircle className="size-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <p className="truncate font-medium">{t.subject}</p>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {t.number}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {t._count.messages} сообщ. · {new Date(t.lastMessageAt).toLocaleString("ru-RU")}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${STATUS_TONE[t.status]}`}
                  >
                    {STATUS_LABEL[t.status]}
                  </span>
                  {t.unreadByCustomer > 0 && (
                    <span className="rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-bold text-white">
                      {t.unreadByCustomer}
                    </span>
                  )}
                  <ChevronRight className="size-4 text-muted-foreground" />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <Button asChild variant="outline" className="rounded-full">
        <Link href="/">К каталогу</Link>
      </Button>
    </div>
  );
}
