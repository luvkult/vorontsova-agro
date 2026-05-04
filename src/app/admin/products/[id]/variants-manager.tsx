"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ConfirmDialog } from "@/components/confirm-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  deleteVariantAction,
  saveVariantAction,
  type ProductActionState,
} from "../actions";
import { formatPrice } from "@/lib/money";

type Variant = {
  id: string;
  sku: string;
  name: string;
  priceDelta: number;
  stock: number;
  isActive: boolean;
};

const initial: ProductActionState = {};

export function VariantsManager({
  productId,
  variants,
}: {
  productId: string;
  variants: Variant[];
}) {
  const [editing, setEditing] = useState<Variant | "new" | null>(null);
  const [pendingDelete, startDelete] = useTransition();

  function handleDelete(id: string) {
    startDelete(async () => {
      const r = await deleteVariantAction(id);
      if (r.error) toast.error(r.error);
      else toast.success("Вариант удалён");
    });
  }

  return (
    <section className="rounded-2xl border border-border bg-card p-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-heading text-lg font-semibold">Варианты</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Каждый вариант — это отдельный SKU и собственный остаток.
          </p>
        </div>
        <Button
          type="button"
          onClick={() => setEditing("new")}
          className="rounded-full bg-foreground text-background hover:bg-foreground/85"
        >
          <Plus className="size-4" />
          Новый вариант
        </Button>
      </div>

      <ul className="mt-4 divide-y divide-border">
        {variants.length === 0 && (
          <li className="py-4 text-sm text-muted-foreground">
            У товара нет вариантов. Создайте хотя бы один — без него заказ не
            оформится.
          </li>
        )}
        {variants.map((v) => (
          <li
            key={v.id}
            className="flex flex-wrap items-center gap-3 py-3 text-sm"
          >
            <div className="min-w-0 flex-1">
              <p className="font-medium">{v.name}</p>
              <p className="font-mono text-xs text-muted-foreground">
                {v.sku} · доплата {formatPrice(v.priceDelta)}
              </p>
            </div>
            <span
              className={
                v.stock === 0
                  ? "text-destructive"
                  : v.stock < 5
                    ? "text-warning"
                    : "text-muted-foreground"
              }
            >
              {v.stock} шт.
            </span>
            <span
              className={`rounded-full px-2.5 py-1 text-xs ${
                v.isActive
                  ? "bg-success/15 text-success"
                  : "bg-muted text-muted-foreground"
              }`}
            >
              {v.isActive ? "активен" : "отключён"}
            </span>
            <Button
              type="button"
              variant="outline"
              onClick={() => setEditing(v)}
              className="rounded-full"
            >
              Изменить
            </Button>
            <ConfirmDialog
              title="Удалить вариант?"
              description={`«${v.name}» будет удалён. Если он использовался в заказах — вариант нельзя удалить, отключите его флагом «Активен».`}
              confirmLabel="Удалить"
              destructive
              onConfirm={() => handleDelete(v.id)}
              trigger={
                <Button
                  type="button"
                  variant="outline"
                  disabled={pendingDelete}
                  className="rounded-full"
                >
                  <Trash2 className="size-3.5" />
                </Button>
              }
            />
          </li>
        ))}
      </ul>

      <VariantDialog
        productId={productId}
        editing={editing}
        onClose={() => setEditing(null)}
      />
    </section>
  );
}

function VariantDialog({
  productId,
  editing,
  onClose,
}: {
  productId: string;
  editing: Variant | "new" | null;
  onClose: () => void;
}) {
  const [state, action, pending] = useActionState(saveVariantAction, initial);

  useEffect(() => {
    if (state.ok) {
      toast.success(editing === "new" ? "Вариант создан" : "Вариант обновлён");
      onClose();
    } else if (state.error) {
      toast.error("Не удалось сохранить", { description: state.error });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  const open = editing !== null;
  const isEdit = editing !== null && editing !== "new";

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {isEdit ? "Редактирование варианта" : "Новый вариант"}
          </DialogTitle>
          <DialogDescription>
            Цена варианта = базовая цена товара + «доплата».
          </DialogDescription>
        </DialogHeader>
        <form action={action} className="space-y-4">
          <input type="hidden" name="productId" value={productId} />
          {isEdit && <input type="hidden" name="id" value={editing.id} />}

          <div className="space-y-1.5">
            <Label htmlFor="variant-name">
              Название <span className="text-destructive">*</span>
            </Label>
            <Input
              id="variant-name"
              name="name"
              required
              defaultValue={isEdit ? editing.name : ""}
              maxLength={120}
              placeholder="Standart, 230 В"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="variant-sku">
              SKU варианта <span className="text-destructive">*</span>
            </Label>
            <Input
              id="variant-sku"
              name="sku"
              required
              defaultValue={isEdit ? editing.sku : ""}
              maxLength={60}
              placeholder="STIHL-MS-180-STD"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="variant-priceDelta">Доплата (копейки)</Label>
              <Input
                id="variant-priceDelta"
                name="priceDelta"
                type="number"
                defaultValue={isEdit ? editing.priceDelta : 0}
                placeholder="0"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="variant-stock">Остаток</Label>
              <Input
                id="variant-stock"
                name="stock"
                type="number"
                min={0}
                defaultValue={isEdit ? editing.stock : 0}
              />
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="isActive"
              defaultChecked={isEdit ? editing.isActive : true}
              className="size-4 rounded"
            />
            Активен
          </label>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              className="rounded-full"
            >
              Отмена
            </Button>
            <Button
              type="submit"
              disabled={pending}
              className="rounded-full bg-foreground text-background hover:bg-foreground/85"
            >
              {pending
                ? "Сохраняем…"
                : isEdit
                  ? "Сохранить"
                  : "Создать"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// Re-export for type-only use elsewhere if needed.
export type { Variant };
