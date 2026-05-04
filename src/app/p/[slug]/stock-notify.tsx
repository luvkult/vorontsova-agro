"use client";

import { useActionState, useEffect, useState } from "react";
import { Bell, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { notifyStockAction, type StockNotifyState } from "./actions";

const initial: StockNotifyState = {};

export function StockNotify({ productId }: { productId: string }) {
  const [state, action, pending] = useActionState(notifyStockAction, initial);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (state.ok) setDone(true);
  }, [state]);

  if (done) {
    return (
      <div className="flex items-start gap-3 rounded-xl border border-success/30 bg-success/5 p-4 text-sm">
        <CheckCircle2 className="size-5 shrink-0 text-success" />
        <div>
          <p className="font-medium text-foreground">Проверьте почту</p>
          <p className="text-xs text-muted-foreground">
            Отправили письмо для подтверждения подписки. Перейдите по ссылке —
            мы сообщим, когда товар появится на складе.
          </p>
        </div>
      </div>
    );
  }

  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="productId" value={productId} />
      <p className="flex items-center gap-2 text-sm font-medium">
        <Bell className="size-4 text-brand" />
        Сообщить, когда появится в наличии
      </p>
      <div className="flex gap-2">
        <Input
          name="email"
          type="email"
          required
          placeholder="ваш@email.ru"
          className="h-10 rounded-full"
        />
        <Button
          type="submit"
          disabled={pending}
          className="h-10 rounded-full bg-foreground px-4 text-background hover:bg-foreground/90"
        >
          {pending ? "…" : "Сообщить"}
        </Button>
      </div>
      {state.error && (
        <p className="text-xs text-destructive">{state.error}</p>
      )}
    </form>
  );
}
