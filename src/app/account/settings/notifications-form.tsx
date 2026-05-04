"use client";

import { useActionState, useEffect } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { type ActionState, updateNotificationsAction } from "../actions";
import type { NotificationPrefs } from "@/lib/notification-prefs";

const initial: ActionState = {};

const TOGGLES: { key: keyof NotificationPrefs; label: string; description: string }[] = [
  {
    key: "orderUpdates",
    label: "Статусы заказов",
    description: "Уведомления об оплате, отправке и доставке. Рекомендуется включить.",
  },
  {
    key: "promotions",
    label: "Скидки и промокоды",
    description: "Анонсы акций и персональные предложения по email.",
  },
  {
    key: "newsletter",
    label: "Новости магазина",
    description: "Дайджест новинок раз в 2 недели.",
  },
  {
    key: "sms",
    label: "SMS-уведомления",
    description: "Дублируем критичные статусы заказов SMS на ваш телефон.",
  },
];

export function NotificationsForm({ defaults }: { defaults: NotificationPrefs }) {
  const [state, action, pending] = useActionState(updateNotificationsAction, initial);

  useEffect(() => {
    if (state.ok) toast.success("Настройки сохранены");
  }, [state.ok]);

  return (
    <form action={action} className="space-y-3">
      {TOGGLES.map((t) => (
        <label
          key={t.key}
          className="flex cursor-pointer items-start gap-3 rounded-2xl border border-border bg-card p-4 transition-colors hover:bg-secondary/40"
        >
          <input
            type="checkbox"
            name={t.key}
            defaultChecked={defaults[t.key]}
            className="mt-0.5 size-5 shrink-0 rounded border-border"
          />
          <div className="flex-1">
            <p className="text-sm font-medium">{t.label}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">{t.description}</p>
          </div>
        </label>
      ))}
      <div className="pt-2">
        <Button
          type="submit"
          disabled={pending}
          className="rounded-full bg-foreground text-background hover:bg-foreground/85"
        >
          {pending ? "Сохраняем…" : "Сохранить настройки"}
        </Button>
      </div>
    </form>
  );
}
