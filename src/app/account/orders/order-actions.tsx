"use client";

import Link from "next/link";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { FileText, Repeat, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { useCart } from "@/lib/cart-store";
import { cancelOrderAction, getOrderItemsForRepeat } from "./actions";

type Props = {
  orderId: string;
  orderNumber: string;
  canCancel: boolean;
};

export function OrderActions({ orderId, orderNumber, canCancel }: Props) {
  const router = useRouter();
  const add = useCart((s) => s.add);
  const [pending, startTransition] = useTransition();

  function handleRepeat() {
    startTransition(async () => {
      const items = await getOrderItemsForRepeat(orderId);
      if (!items) {
        toast.error("Не удалось получить состав заказа");
        return;
      }
      let added = 0;
      let skipped = 0;
      for (const it of items) {
        const r = add(it);
        if (r.ok) added += 1;
        else skipped += 1;
      }
      if (added > 0) {
        toast.success(
          `Добавлено в корзину · ${added} ${
            added === 1 ? "товар" : added < 5 ? "товара" : "товаров"
          }`,
          {
            description:
              skipped > 0
                ? `Пропущено: ${skipped} (нет на складе или сняты с продажи).`
                : `Из заказа ${orderNumber}.`,
            action: { label: "В корзину", onClick: () => router.push("/cart") },
          }
        );
      } else {
        toast.error("Ничего не удалось добавить", {
          description: "Все позиции из заказа недоступны.",
        });
      }
    });
  }

  return (
    <div className="flex flex-wrap gap-2">
      <Button
        type="button"
        variant="outline"
        onClick={handleRepeat}
        disabled={pending}
        className="rounded-full"
      >
        <Repeat className="size-4" />
        Повторить заказ
      </Button>
      <Button
        asChild
        type="button"
        variant="outline"
        className="rounded-full"
      >
        <Link
          href={`/account/orders/${orderNumber}/invoice`}
          target="_blank"
          rel="noopener noreferrer"
        >
          <FileText className="size-4" />
          Скачать чек
        </Link>
      </Button>
      {canCancel && (
        <ConfirmDialog
          title="Отменить заказ?"
          description={`Заказ ${orderNumber} будет отменён. Это действие нельзя отменить.`}
          confirmLabel="Отменить заказ"
          destructive
          onConfirm={() => {
            startTransition(async () => {
              const r = await cancelOrderAction(orderId);
              if (r.error) toast.error(r.error);
              else {
                toast.success("Заказ отменён");
                router.refresh();
              }
            });
          }}
          trigger={
            <Button
              type="button"
              variant="outline"
              className="rounded-full text-destructive hover:bg-destructive/10 hover:text-destructive"
            >
              <X className="size-4" />
              Отменить заказ
            </Button>
          }
        />
      )}
    </div>
  );
}
