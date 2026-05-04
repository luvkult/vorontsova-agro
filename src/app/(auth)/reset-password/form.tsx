"use client";

import Link from "next/link";
import { useActionState } from "react";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { resetPasswordAction, type AuthState } from "../actions";

const initial: AuthState = {};

export function ResetPasswordForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(resetPasswordAction, initial);

  if (state.ok) {
    return (
      <div className="mt-6 space-y-4">
        <div className="flex items-start gap-3 rounded-xl border border-success/30 bg-success/5 p-4 text-sm">
          <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" />
          <div>
            <p className="font-medium text-foreground">Пароль обновлён</p>
            <p className="mt-1 text-xs text-muted-foreground">
              Войдите в аккаунт с новым паролем. На остальных устройствах
              сессии завершены.
            </p>
          </div>
        </div>
        <Link
          href="/sign-in"
          className="block h-11 rounded-full bg-foreground px-6 text-center text-sm font-medium leading-[44px] text-background transition-colors hover:bg-foreground/90"
        >
          Войти
        </Link>
      </div>
    );
  }

  return (
    <form action={action} className="mt-6 space-y-4">
      <input type="hidden" name="token" value={token} />
      <div className="space-y-1.5">
        <Label htmlFor="password">Новый пароль</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          placeholder="Минимум 8 символов: буква + цифра"
          autoFocus
        />
        {state.fieldErrors?.password && (
          <p className="text-xs text-destructive">
            {state.fieldErrors.password}
          </p>
        )}
      </div>
      {state.error && (
        <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {state.error}
        </p>
      )}
      <Button
        type="submit"
        disabled={pending}
        className="h-11 w-full rounded-full bg-foreground text-background hover:bg-foreground/90"
      >
        {pending ? "Сохраняем…" : "Установить пароль"}
      </Button>
    </form>
  );
}
