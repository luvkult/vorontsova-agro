"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { Pencil, Plus, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { formatPrice } from "@/lib/money";
import {
  deleteCouponAction,
  resetCouponUsageAction,
  saveCouponAction,
  type CouponActionState,
} from "./actions";

const initial: CouponActionState = {};

export type CouponRow = {
  id: string;
  code: string;
  type: "PERCENT" | "FIXED";
  value: number;
  minOrderTotal: number;
  maxDiscount: number | null;
  usageLimit: number | null;
  usageCount: number;
  perUserLimit: number | null;
  validFrom: string | null;
  validTo: string | null;
  description: string | null;
  isActive: boolean;
};

export function CouponsAdmin({ coupons }: { coupons: CouponRow[] }) {
  const [editing, setEditing] = useState<CouponRow | "new" | null>(null);
  const [pendingDelete, startDelete] = useTransition();

  function handleDelete(id: string) {
    startDelete(async () => {
      const r = await deleteCouponAction(id);
      if (r.error) {
        if (r.ok) toast.info(r.error);
        else toast.error(r.error);
      } else {
        toast.success("Купон удалён");
      }
    });
  }

  function handleReset(id: string, code: string) {
    startDelete(async () => {
      const r = await resetCouponUsageAction(id);
      if (r.error) toast.error(r.error);
      else toast.success(`Счётчик ${code} обнулён`);
    });
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-heading text-3xl font-bold tracking-tight md:text-4xl">
            Промокоды
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {coupons.length}{" "}
            {coupons.length === 1
              ? "купон"
              : coupons.length < 5
                ? "купона"
                : "купонов"}{" "}
            ·{" "}
            {coupons.filter((c) => c.isActive).length} активных
          </p>
        </div>
        <Button
          type="button"
          onClick={() => setEditing("new")}
          className="rounded-full bg-foreground text-background hover:bg-foreground/85"
        >
          <Plus className="size-4" />
          Новый купон
        </Button>
      </header>
      <div className="overflow-x-auto rounded-3xl border border-border bg-card">
        <table className="w-full text-sm">
          <thead className="text-xs uppercase tracking-wider text-muted-foreground">
            <tr className="border-b border-border">
              <th className="px-5 py-3 text-left">Код</th>
              <th className="px-5 py-3 text-left">Скидка</th>
              <th className="px-5 py-3 text-left">Минимум</th>
              <th className="px-5 py-3 text-left">Использовано</th>
              <th className="px-5 py-3 text-left">Действует</th>
              <th className="px-5 py-3 text-left">Статус</th>
              <th className="px-5 py-3 text-right"></th>
            </tr>
          </thead>
          <tbody>
            {coupons.map((c) => (
              <tr
                key={c.id}
                className="border-b border-border last:border-b-0"
              >
                <td className="px-5 py-3 font-mono font-semibold">{c.code}</td>
                <td className="px-5 py-3">
                  {c.type === "PERCENT"
                    ? `${c.value}%`
                    : formatPrice(c.value)}
                  {c.maxDiscount && c.type === "PERCENT" && (
                    <span className="ml-2 text-xs text-muted-foreground">
                      макс. {formatPrice(c.maxDiscount)}
                    </span>
                  )}
                </td>
                <td className="px-5 py-3 text-muted-foreground">
                  {c.minOrderTotal > 0 ? formatPrice(c.minOrderTotal) : "—"}
                </td>
                <td className="px-5 py-3 text-muted-foreground">
                  {c.usageCount}
                  {c.usageLimit ? ` / ${c.usageLimit}` : ""}
                </td>
                <td className="px-5 py-3 text-xs text-muted-foreground">
                  {c.validFrom ?? "—"} → {c.validTo ?? "∞"}
                </td>
                <td className="px-5 py-3">
                  {c.isActive ? (
                    <span className="rounded-full bg-success/15 px-2 py-1 text-xs text-success">
                      активен
                    </span>
                  ) : (
                    <span className="rounded-full bg-muted px-2 py-1 text-xs">
                      отключён
                    </span>
                  )}
                </td>
                <td className="px-5 py-3 text-right">
                  <div className="flex justify-end gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setEditing(c)}
                      className="rounded-full"
                      aria-label="Редактировать"
                    >
                      <Pencil className="size-3.5" />
                    </Button>
                    <ConfirmDialog
                      title={`Сбросить счётчик «${c.code}»?`}
                      description={`Использовано: ${c.usageCount}${c.usageLimit ? ` из ${c.usageLimit}` : ""}. Обнуление не отменяет уже принятые заказы — лишь обнуляет глобальный счётчик использований.`}
                      confirmLabel="Сбросить"
                      onConfirm={() => handleReset(c.id, c.code)}
                      trigger={
                        <Button
                          type="button"
                          variant="outline"
                          disabled={pendingDelete}
                          className="rounded-full"
                          aria-label="Сбросить счётчик"
                        >
                          <RotateCcw className="size-3.5" />
                        </Button>
                      }
                    />
                    <ConfirmDialog
                      title={`Удалить «${c.code}»?`}
                      description="Если купон уже использован — будет лишь отключён."
                      confirmLabel="Удалить"
                      destructive
                      onConfirm={() => handleDelete(c.id)}
                      trigger={
                        <Button
                          type="button"
                          variant="outline"
                          disabled={pendingDelete}
                          className="rounded-full"
                          aria-label="Удалить"
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      }
                    />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <CouponDialog
        editing={editing}
        onClose={() => setEditing(null)}
      />
    </div>
  );
}

function CouponDialog({
  editing,
  onClose,
}: {
  editing: CouponRow | "new" | null;
  onClose: () => void;
}) {
  const [state, action, pending] = useActionState(saveCouponAction, initial);

  useEffect(() => {
    if (state.ok) {
      toast.success(editing === "new" ? "Купон создан" : "Сохранено");
      onClose();
    } else if (state.error) {
      toast.error("Не удалось сохранить", { description: state.error });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  // Sticky last-edit during the dialog's close animation so the title
  // doesn't flash from "Редактирование купона" to "Новый купон" before
  // unmount when `editing` flips to null.
  const lastEditingRef = useRef<typeof editing>(null);
  if (editing !== null) lastEditingRef.current = editing;
  const renderEditing = editing ?? lastEditingRef.current;
  const open = editing !== null;
  const isEdit = renderEditing !== null && renderEditing !== "new";

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {isEdit ? "Редактирование купона" : "Новый купон"}
          </DialogTitle>
          <DialogDescription>
            Все суммы — в копейках (599000 = 5 990 ₽).
          </DialogDescription>
        </DialogHeader>
        <form
          action={action}
          key={isEdit ? renderEditing.id : "new"}
          className="space-y-4"
        >
          {isEdit && <input type="hidden" name="id" value={renderEditing.id} />}

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="cp-code">
                Код <span className="text-destructive">*</span>
              </Label>
              <Input
                id="cp-code"
                name="code"
                required
                defaultValue={isEdit ? renderEditing.code : ""}
                maxLength={40}
                placeholder="WELCOME10"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cp-type">
                Тип <span className="text-destructive">*</span>
              </Label>
              <Select
                name="type"
                defaultValue={isEdit ? renderEditing.type : "PERCENT"}
              >
                <SelectTrigger id="cp-type" className="h-10 rounded-lg">
                  <SelectValue>
                    {(v) =>
                      v === "PERCENT"
                        ? "Процент"
                        : v === "FIXED"
                          ? "Фикс. сумма"
                          : String(v)
                    }
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="PERCENT">Процент</SelectItem>
                  <SelectItem value="FIXED">Фикс. сумма</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="cp-value">
                Значение <span className="text-destructive">*</span>
              </Label>
              <Input
                id="cp-value"
                name="value"
                type="number"
                required
                min={1}
                defaultValue={isEdit ? renderEditing.value : 10}
              />
              <p className="text-xs text-muted-foreground">
                % для PERCENT, копейки для FIXED.
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cp-max">Потолок скидки (для PERCENT)</Label>
              <Input
                id="cp-max"
                name="maxDiscount"
                type="number"
                min={0}
                defaultValue={isEdit ? renderEditing.maxDiscount ?? "" : ""}
                placeholder="100000  (= 1 000 ₽)"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="cp-min">Минимальная сумма заказа</Label>
              <Input
                id="cp-min"
                name="minOrderTotal"
                type="number"
                min={0}
                defaultValue={isEdit ? renderEditing.minOrderTotal : 0}
                placeholder="0"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cp-limit">Лимит использований всего</Label>
              <Input
                id="cp-limit"
                name="usageLimit"
                type="number"
                min={1}
                defaultValue={isEdit ? renderEditing.usageLimit ?? "" : ""}
                placeholder="без лимита"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="cp-per">Лимит на пользователя</Label>
              <Input
                id="cp-per"
                name="perUserLimit"
                type="number"
                min={1}
                defaultValue={isEdit ? renderEditing.perUserLimit ?? "" : ""}
                placeholder="без лимита"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1.5">
                <Label htmlFor="cp-from">Действует с</Label>
                <Input
                  id="cp-from"
                  name="validFrom"
                  type="date"
                  defaultValue={isEdit ? renderEditing.validFrom ?? "" : ""}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cp-to">по</Label>
                <Input
                  id="cp-to"
                  name="validTo"
                  type="date"
                  defaultValue={isEdit ? renderEditing.validTo ?? "" : ""}
                />
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cp-desc">Описание (для админов)</Label>
            <Textarea
              id="cp-desc"
              name="description"
              rows={2}
              maxLength={500}
              defaultValue={isEdit ? renderEditing.description ?? "" : ""}
            />
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="isActive"
              defaultChecked={isEdit ? renderEditing.isActive : true}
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
              {pending ? "Сохраняем…" : isEdit ? "Сохранить" : "Создать"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
