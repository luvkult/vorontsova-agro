"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil } from "lucide-react";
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
import { PhoneInput } from "@/components/ui/phone-input";
import { updateProfileAction, type ActionState } from "./actions";

const initial: ActionState = {};

type Props = {
  defaultName: string;
  defaultPhone: string;
};

export function ProfileEditDialog({ defaultName, defaultPhone }: Props) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(updateProfileAction, initial);
  const router = useRouter();

  useEffect(() => {
    if (state.ok) {
      toast.success("Профиль обновлён");
      setOpen(false);
      router.refresh();
    }
  }, [state.ok, router]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button
        type="button"
        variant="outline"
        onClick={() => setOpen(true)}
        className="h-10 w-full gap-2 whitespace-nowrap rounded-full md:w-auto"
      >
        <Pencil className="size-4" />
        Изменить
      </Button>
      <DialogContent className="sm:max-w-md">
        <div className="p-6">
          <DialogTitle className="font-heading text-xl font-bold">
            Редактирование профиля
          </DialogTitle>
          <DialogDescription className="mt-1 text-sm">
            Имя видно при оформлении заказа и в отзывах. Телефон используется
            для подтверждения доставки.
          </DialogDescription>

          <form action={action} className="mt-5 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="name">Имя</Label>
              <Input
                id="name"
                name="name"
                defaultValue={defaultName}
                required
              />
              {state.fieldErrors?.name && (
                <p className="text-xs text-destructive">
                  {state.fieldErrors.name}
                </p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="phone">Телефон</Label>
              <PhoneInput id="phone" name="phone" defaultValue={defaultPhone} />
              {state.fieldErrors?.phone && (
                <p className="text-xs text-destructive">
                  {state.fieldErrors.phone}
                </p>
              )}
            </div>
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
                className="rounded-full"
              >
                Отмена
              </Button>
              <Button
                type="submit"
                disabled={pending}
                className="rounded-full bg-foreground text-background hover:bg-foreground/85"
              >
                {pending ? "Сохраняем…" : "Сохранить"}
              </Button>
            </div>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}
