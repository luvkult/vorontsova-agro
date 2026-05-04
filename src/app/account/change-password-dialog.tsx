"use client";

import { useActionState, useEffect, useState } from "react";
import { KeyRound } from "lucide-react";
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
import { changePasswordAction, type ActionState } from "./actions";

const initial: ActionState = {};

export function ChangePasswordDialog() {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(changePasswordAction, initial);

  useEffect(() => {
    if (state.ok) {
      toast.success("Пароль изменён");
      setOpen(false);
    }
  }, [state.ok]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button
        type="button"
        variant="outline"
        onClick={() => setOpen(true)}
        className="h-10 w-full gap-2 whitespace-nowrap rounded-full md:w-auto"
      >
        <KeyRound className="size-4" />
        Пароль
      </Button>
      <DialogContent className="sm:max-w-md">
        <div className="p-6">
          <DialogTitle className="font-heading text-xl font-bold">
            Смена пароля
          </DialogTitle>
          <DialogDescription className="mt-1 text-sm">
            Минимум 8 символов: одна буква и одна цифра.
          </DialogDescription>

          <form action={action} className="mt-5 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="currentPassword">Текущий пароль</Label>
              <Input
                id="currentPassword"
                name="currentPassword"
                type="password"
                autoComplete="current-password"
                required
              />
              {state.fieldErrors?.currentPassword && (
                <p className="text-xs text-destructive">
                  {state.fieldErrors.currentPassword}
                </p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="newPassword">Новый пароль</Label>
              <Input
                id="newPassword"
                name="newPassword"
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
              />
              {state.fieldErrors?.newPassword && (
                <p className="text-xs text-destructive">
                  {state.fieldErrors.newPassword}
                </p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="confirmPassword">Повторите новый пароль</Label>
              <Input
                id="confirmPassword"
                name="confirmPassword"
                type="password"
                autoComplete="new-password"
                required
              />
              {state.fieldErrors?.confirmPassword && (
                <p className="text-xs text-destructive">
                  {state.fieldErrors.confirmPassword}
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
              >
                Отмена
              </Button>
              <Button
                type="submit"
                disabled={pending}
                className="rounded-full bg-foreground text-background hover:bg-foreground/85"
              >
                {pending ? "Меняем…" : "Сменить"}
              </Button>
            </div>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}
