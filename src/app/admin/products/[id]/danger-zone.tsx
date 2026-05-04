"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { deleteProductAction } from "../actions";

export function ProductDangerZone({
  productId,
  productName,
}: {
  productId: string;
  productName: string;
}) {
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  function handleDelete() {
    startTransition(async () => {
      const r = await deleteProductAction(productId);
      if ("error" in r && r.error) {
        toast.error("Не удалось удалить", { description: r.error });
        return;
      }
      toast.success("Товар архивирован");
      router.push("/admin/products");
    });
  }

  return (
    <section className="rounded-2xl border border-destructive/30 bg-destructive/5 p-5">
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 size-5 shrink-0 text-destructive" />
        <div className="flex-1">
          <h2 className="font-heading text-lg font-semibold text-destructive">
            Опасная зона
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Товар будет архивирован (мягкое удаление). Заказы с этим товаром
            сохранят его снапшот для отчётности по 54-ФЗ. Восстановить можно
            через БД.
          </p>
        </div>
        <ConfirmDialog
          title={`Удалить «${productName}»?`}
          description="Товар исчезнет из каталога, но останется в истории заказов."
          confirmLabel="Архивировать"
          destructive
          onConfirm={handleDelete}
          trigger={
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              className="rounded-full"
            >
              <Trash2 className="size-4" />
              Архивировать
            </Button>
          }
        />
      </div>
    </section>
  );
}
