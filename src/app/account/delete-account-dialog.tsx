"use client";

import { useActionState, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { deleteAccountAction, type ActionState } from "./actions";

const initial: ActionState = {};

// Destructive confirmation with an extra checkbox gate. Built on the same
// `<AlertDialog>` primitive as `<ConfirmDialog />` so layout (centered text
// on mobile / left-aligned on sm+, footer with two pill buttons, no close X)
// matches every other destructive popup on the site — single visual pattern.
export function DeleteAccountDialog() {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(deleteAccountAction, initial);
  const router = useRouter();

  useEffect(() => {
    if (state.ok) {
      toast.success("Аккаунт удалён");
      setOpen(false);
      router.push("/");
      router.refresh();
    }
  }, [state.ok, router]);

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <Button
        type="button"
        variant="outline"
        onClick={() => setOpen(true)}
        className="h-10 gap-2 whitespace-nowrap rounded-full text-destructive hover:bg-destructive/10 hover:text-destructive"
      >
        <AlertTriangle className="size-4" />
        Удалить аккаунт
      </Button>

      <AlertDialogContent size="sm">
        <AlertDialogHeader>
          <AlertDialogTitle>Удалить аккаунт?</AlertDialogTitle>
          <AlertDialogDescription className="space-y-2">
            <span className="block">
              Профиль, избранное, адреса и активные сессии будут удалены.
            </span>
            <span className="block">
              История заказов сохранится в обезличенном виде — этого требует
              54-ФЗ (хранение фискальных данных 6 лет).
            </span>
            <span className="block">Восстановить аккаунт нельзя.</span>
          </AlertDialogDescription>
        </AlertDialogHeader>

        <form action={action} className="space-y-3">
          <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-border bg-secondary/40 p-3 text-left text-sm">
            <input
              type="checkbox"
              name="confirmation"
              value="УДАЛИТЬ"
              required
              className="mt-0.5 size-4 shrink-0 rounded border-border"
            />
            <span>
              Я понимаю, что после удаления восстановить аккаунт и связанные
              с ним данные не получится.
            </span>
          </label>
          {state.fieldErrors?.confirmation && (
            <p className="text-xs text-destructive">
              {state.fieldErrors.confirmation}
            </p>
          )}
          {state.error && (
            <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {state.error}
            </p>
          )}

          <AlertDialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
              className="rounded-full"
            >
              Передумал
            </Button>
            <Button
              type="submit"
              disabled={pending}
              className="rounded-full bg-destructive text-white hover:bg-destructive/90"
            >
              {pending ? "Удаляем…" : "Удалить аккаунт"}
            </Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
