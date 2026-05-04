"use client";

import { useActionState } from "react";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { TurnstileWidget } from "@/components/auth/turnstile-widget";
import { requestPasswordResetAction, type AuthState } from "../actions";

const initial: AuthState = {};

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState(
    requestPasswordResetAction,
    initial
  );

  if (state.ok) {
    return (
      <div className="mt-6 flex items-start gap-3 rounded-xl border border-success/30 bg-success/5 p-4 text-sm">
        <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" />
        <div>
          <p className="font-medium text-foreground">Проверьте почту</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Если такой email зарегистрирован — мы отправили ссылку для сброса
            пароля. Ссылка действует 1 час.
          </p>
        </div>
      </div>
    );
  }

  return (
    <form action={action} className="mt-6 space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="email">Email</Label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          autoFocus
        />
      </div>
      <TurnstileWidget />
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
        {pending ? "Отправляем…" : "Отправить ссылку"}
      </Button>
    </form>
  );
}
