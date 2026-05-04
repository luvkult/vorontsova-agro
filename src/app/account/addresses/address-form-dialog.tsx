"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Pencil } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { saveAddressAction, type AddressActionState } from "./actions";

const initial: AddressActionState = {};

type AddressDefaults = {
  id?: string;
  fullName?: string;
  phone?: string;
  cityName?: string;
  region?: string | null;
  postalCode?: string | null;
  street?: string;
  house?: string | null;
  apartment?: string | null;
  comment?: string | null;
  isDefault?: boolean;
};

type Props = {
  mode: "create" | "edit";
  defaults?: AddressDefaults;
};

export function AddressFormDialog({ mode, defaults }: Props) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(saveAddressAction, initial);
  const router = useRouter();

  useEffect(() => {
    if (state.ok) {
      toast.success(mode === "create" ? "Адрес добавлен" : "Адрес обновлён");
      setOpen(false);
      router.refresh();
    }
  }, [state.ok, mode, router]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {mode === "create" ? (
        <Button
          type="button"
          onClick={() => setOpen(true)}
          className="h-11 gap-2 rounded-full bg-foreground text-background hover:bg-foreground/85"
        >
          <Plus className="size-4" />
          Добавить адрес
        </Button>
      ) : (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setOpen(true)}
          className="rounded-full"
        >
          <Pencil className="size-3.5" />
          Изменить
        </Button>
      )}
      <DialogContent className="max-w-lg sm:max-w-lg">
        <div className="max-h-[85vh] overflow-y-auto p-6">
          <DialogTitle className="font-heading text-xl font-bold">
            {mode === "create" ? "Новый адрес" : "Редактирование адреса"}
          </DialogTitle>
          <DialogDescription className="mt-1 text-sm">
            Адрес используется при оформлении заказов.
          </DialogDescription>

          <form action={action} className="mt-5 space-y-4">
            {defaults?.id && <input type="hidden" name="id" value={defaults.id} />}

            <div className="space-y-1.5">
              <Label htmlFor="fullName">Получатель</Label>
              <Input
                id="fullName"
                name="fullName"
                defaultValue={defaults?.fullName ?? ""}
                required
              />
              {state.fieldErrors?.fullName && (
                <p className="text-xs text-destructive">{state.fieldErrors.fullName}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="phone">Телефон</Label>
              <Input
                id="phone"
                name="phone"
                type="tel"
                defaultValue={defaults?.phone ?? ""}
                placeholder="+7 (___) ___-__-__"
                required
              />
              {state.fieldErrors?.phone && (
                <p className="text-xs text-destructive">{state.fieldErrors.phone}</p>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="cityName">Город</Label>
                <Input
                  id="cityName"
                  name="cityName"
                  defaultValue={defaults?.cityName ?? ""}
                  required
                />
                {state.fieldErrors?.cityName && (
                  <p className="text-xs text-destructive">{state.fieldErrors.cityName}</p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="region">Регион</Label>
                <Input
                  id="region"
                  name="region"
                  defaultValue={defaults?.region ?? ""}
                  placeholder="Приморский край"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-[1fr_140px]">
              <div className="space-y-1.5">
                <Label htmlFor="street">Улица</Label>
                <Input
                  id="street"
                  name="street"
                  defaultValue={defaults?.street ?? ""}
                  required
                />
                {state.fieldErrors?.street && (
                  <p className="text-xs text-destructive">{state.fieldErrors.street}</p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="postalCode">Индекс</Label>
                <Input
                  id="postalCode"
                  name="postalCode"
                  inputMode="numeric"
                  pattern="\d{6}"
                  maxLength={6}
                  defaultValue={defaults?.postalCode ?? ""}
                />
                {state.fieldErrors?.postalCode && (
                  <p className="text-xs text-destructive">{state.fieldErrors.postalCode}</p>
                )}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="house">Дом</Label>
                <Input id="house" name="house" defaultValue={defaults?.house ?? ""} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="apartment">Квартира / офис</Label>
                <Input
                  id="apartment"
                  name="apartment"
                  defaultValue={defaults?.apartment ?? ""}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="comment">Комментарий</Label>
              <Input
                id="comment"
                name="comment"
                defaultValue={defaults?.comment ?? ""}
                placeholder="Этаж, домофон, ориентир"
              />
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="isDefault"
                defaultChecked={defaults?.isDefault}
                className="size-4 rounded border-border"
              />
              Использовать как адрес по умолчанию
            </label>

            {state.error && (
              <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {state.error}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
              >
                Отмена
              </Button>
              <Button
                type="submit"
                disabled={pending}
                className="rounded-full bg-foreground text-background hover:bg-foreground/85"
              >
                {pending ? "Сохраняем…" : mode === "create" ? "Добавить" : "Сохранить"}
              </Button>
            </div>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}
