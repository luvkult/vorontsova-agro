import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ShieldCheck,
  KeyRound,
  Bell,
  History,
  Headphones,
  Activity,
} from "lucide-react";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { USER_ROLE_LABEL } from "@/lib/enum-labels";
import { SoundMuteToggle } from "@/components/sound-mute-toggle";

export const metadata = { title: "Аккаунт" };

// Loopback / link-local addresses are noise in the activity feed when
// developing locally — every login from `localhost` would show "::1".
function isLoopbackIp(ip: string): boolean {
  return (
    ip === "::1" ||
    ip === "127.0.0.1" ||
    ip === "0.0.0.0" ||
    ip === "unknown" ||
    ip.startsWith("::ffff:127.")
  );
}

// Human-readable labels for audit events surfaced in the admin activity feed.
// Anything not listed falls through to the raw type for transparency.
const EVENT_LABEL: Record<string, string> = {
  "signin.success": "Вход в аккаунт",
  "signin.fail": "Неудачная попытка входа",
  "signin.locked": "Аккаунт заблокирован после ошибок",
  signup: "Регистрация",
  signout: "Выход из аккаунта",
  "password.changed": "Пароль изменён",
  "password.reset.requested": "Запрошен сброс пароля",
  "password.reset.completed": "Сброс пароля завершён",
  "email.verified": "Email подтверждён",
  "2fa.enabled": "2FA включена",
  "2fa.disabled": "2FA отключена",
  "2fa.recovery.regenerated": "Резервные коды сгенерированы заново",
  "admin.order.status": "Изменён статус заказа",
  "admin.order.tracking": "Добавлен трек-номер",
  "admin.order.cancel": "Заказ отменён",
  "admin.order.refund": "Возврат по заказу",
  "admin.order.cdek.created": "Заказ передан в СДЭК",
  "admin.order.note": "Заметка к заказу",
  "review.submitted": "Отправлен отзыв",
  "support.ticket.created": "Создан тикет поддержки",
  "support.message.sent": "Сообщение в тикет",
};

// Admin-account hub. Intentionally does NOT mirror the customer profile
// (orders/wishlist/addresses) — Shopify / Stripe / GitHub admin patterns
// keep the staff workspace focused on security, identity and audit.
export default async function AdminAccountPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/sign-in?next=/admin/account");

  const [user, recentEvents] = await Promise.all([
    db.user.findUnique({
      where: { id: session.user.id },
      select: {
        email: true,
        name: true,
        phone: true,
        role: true,
        totpEnabled: true,
        createdAt: true,
      },
    }),
    // Last 15 events touching this admin — both as actor (admin actions on
    // others) and as subject (sign-ins, password changes, 2FA toggles).
    db.auditEvent.findMany({
      where: {
        OR: [
          { userId: session.user.id },
          { actorId: session.user.id },
        ],
      },
      orderBy: { createdAt: "desc" },
      take: 15,
      select: {
        id: true,
        type: true,
        ip: true,
        createdAt: true,
        meta: true,
      },
    }),
  ]);
  if (!user) redirect("/sign-in?next=/admin/account");

  return (
    <section className="space-y-6">
      <header>
        <h1 className="font-heading text-2xl font-bold tracking-tight md:text-3xl">
          Аккаунт
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Настройки доступа администратора. Покупательские разделы (заказы,
          избранное, адреса) живут в&nbsp;
          <Link href="/account" className="underline-offset-2 hover:underline">
            личном кабинете
          </Link>
          .
        </p>
      </header>

      <div className="rounded-2xl border border-border bg-card p-5">
        <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Личность
        </p>
        <div className="mt-3 grid gap-2 text-sm">
          <Row label="Имя" value={user.name ?? "—"} />
          <Row label="Email" value={user.email} mono />
          <Row label="Телефон" value={user.phone ?? "—"} />
          <Row label="Роль" value={USER_ROLE_LABEL[user.role] ?? user.role} />
          <Row
            label="Аккаунт создан"
            value={user.createdAt.toLocaleDateString("ru-RU")}
          />
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <LinkPill href="/account/profile" icon={KeyRound}>
            Изменить профиль
          </LinkPill>
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-card p-5">
        <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
          Безопасность
        </p>
        <div className="mt-3 flex items-start gap-3">
          <ShieldCheck
            className={
              user.totpEnabled
                ? "mt-0.5 size-5 shrink-0 text-success"
                : "mt-0.5 size-5 shrink-0 text-muted-foreground"
            }
          />
          <p className="text-sm">
            {user.totpEnabled
              ? "2FA активна. Резервные коды сгенерированы."
              : "2FA отключена. Включите для защиты админ-доступа."}
          </p>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <LinkPill href="/account/security" icon={ShieldCheck}>
            Пароль и 2FA
          </LinkPill>
          <LinkPill href="/account/notifications" icon={Bell}>
            Уведомления
          </LinkPill>
        </div>
      </div>

      <SoundMuteToggle />

      <div className="rounded-2xl border border-border bg-card p-5">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            Последняя активность
          </p>
          <Activity className="size-3.5 text-muted-foreground" />
        </div>
        {recentEvents.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">
            Журнал пуст — здесь появятся ваши входы, изменения заказов и другие
            ключевые действия.
          </p>
        ) : (
          <ul className="mt-3 space-y-2 text-sm">
            {recentEvents.map((e) => (
              <li
                key={e.id}
                className="flex items-baseline justify-between gap-3 border-b border-border/60 pb-2 last:border-b-0 last:pb-0"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">
                    {EVENT_LABEL[e.type] ?? e.type}
                  </p>
                  {e.ip && !isLoopbackIp(e.ip) && (
                    <p className="font-mono text-[11px] text-muted-foreground">
                      {e.ip}
                    </p>
                  )}
                </div>
                <time
                  dateTime={e.createdAt.toISOString()}
                  className="shrink-0 whitespace-nowrap text-xs text-muted-foreground"
                >
                  {e.createdAt.toLocaleString("ru-RU", {
                    day: "2-digit",
                    month: "2-digit",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </time>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          <LinkPill href="/admin/orders" icon={History}>
            История заказов
          </LinkPill>
          <LinkPill href="/admin/support" icon={Headphones}>
            Тикеты поддержки
          </LinkPill>
        </div>
      </div>
    </section>
  );
}

function Row({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="text-muted-foreground">{label}</span>
      <span className={mono ? "font-mono text-xs" : "font-medium"}>{value}</span>
    </div>
  );
}

function LinkPill({
  href,
  icon: Icon,
  children,
}: {
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className="inline-flex h-9 items-center gap-2 rounded-full border border-border bg-background px-3 text-xs font-medium transition-colors hover:bg-muted"
    >
      <Icon className="size-3.5" />
      {children}
    </Link>
  );
}
