"use client";

import { Trash2 } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { clearAllNotificationsAction } from "./actions";

export function ClearAllNotificationsButton({ count }: { count: number }) {
  const [pending, startTransition] = useTransition();
  return (
    <ConfirmDialog
      title="Очистить уведомления?"
      description={`Будут удалены все ${count} уведомлений. Действие не отменяется — но сами события (заказы, ответы поддержки) останутся в соответствующих разделах.`}
      confirmLabel="Очистить"
      cancelLabel="Передумал"
      destructive
      onConfirm={() =>
        startTransition(async () => {
          await clearAllNotificationsAction();
          toast.success("Уведомления очищены");
        })
      }
      trigger={
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          className="rounded-full"
        >
          <Trash2 className="size-4" />
          Очистить
        </Button>
      }
    />
  );
}
