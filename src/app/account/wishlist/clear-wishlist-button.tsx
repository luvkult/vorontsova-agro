"use client";

import { useTransition } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { clearWishlistAction } from "@/app/wishlist/actions";
import { useWishlist } from "@/lib/wishlist-store";

export function ClearWishlistButton({ count }: { count: number }) {
  const [pending, startTransition] = useTransition();
  const reset = useWishlist((s) => s.clear);
  const word = count === 1 ? "товар" : count < 5 ? "товара" : "товаров";

  function handleConfirm() {
    startTransition(async () => {
      const r = await clearWishlistAction();
      if (r.error) {
        toast.error(r.error);
      } else {
        reset();
        toast.success("Избранное очищено", {
          description: `Удалено ${r.removed ?? count} ${word}.`,
        });
      }
    });
  }

  return (
    <ConfirmDialog
      trigger={
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={pending}
          className="h-9 gap-2 rounded-full text-xs"
        >
          <Trash2 className="size-3.5" />
          Очистить
        </Button>
      }
      title="Очистить избранное?"
      description={`Из избранного будут удалены все ${count} ${word}. Действие нельзя отменить одной кнопкой — товары можно вернуть только заново.`}
      confirmLabel="Очистить"
      cancelLabel="Передумал"
      destructive
      onConfirm={handleConfirm}
    />
  );
}
