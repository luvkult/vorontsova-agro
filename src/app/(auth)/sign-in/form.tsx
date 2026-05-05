"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuthModal } from "@/lib/auth-modal-store";
import { safeNextPath } from "@/lib/safe-redirect";
import { TurnstileWidget, resetTurnstile } from "@/components/auth/turnstile-widget";
import { signInAction, type AuthState } from "../actions";

const initial: AuthState = {};

export function SignInForm() {
  const [state, action, pending] = useActionState(signInAction, initial);
  const router = useRouter();
  const searchParams = useSearchParams();
  const handledRef = useRef(false);

  // React 19 resets the form after each `useActionState` action. To carry
  // email + password across the credential → TOTP step transition we capture
  // them on submit into refs and re-emit as hidden inputs on the TOTP step.
  // Without this the second submit reaches the server with empty fields and
  // zod fails silently from the user's POV ("ничего не происходит").
  const credentialsRef = useRef<{ email: string; password: string }>({
    email: "",
    password: "",
  });

  useEffect(() => {
    if (state.error || state.fieldErrors) resetTurnstile();
  }, [state]);

  useEffect(() => {
    if (!state.ok || handledRef.current) return;
    handledRef.current = true;
    toast.success("С возвращением!", {
      description: "Вы успешно вошли в аккаунт.",
    });
    const modal = useAuthModal.getState();
    const wasModalOpen = modal.mode !== null;
    if (wasModalOpen) {
      const next = modal.nextUrl;
      modal.close();
      if (next) router.push(safeNextPath(next));
      else router.refresh();
    } else {
      router.push(safeNextPath(searchParams.get("next")));
    }
  }, [state.ok, router, searchParams]);

  const showTotp = state.totpRequired === true;
  const [useRecovery, setUseRecovery] = useState(false);

  return (
    <form
      action={(fd) => {
        // Stash credentials *before* React's form-reset flushes the inputs.
        // TOTP / recovery resubmits then come from refs via hidden inputs.
        const e = String(fd.get("email") ?? "");
        const p = String(fd.get("password") ?? "");
        if (e) credentialsRef.current.email = e;
        if (p) credentialsRef.current.password = p;
        return action(fd);
      }}
      className="mt-6 space-y-4"
    >
      {!showTotp && (
        <>
          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
              placeholder="ivan@example.com"
            />
            {state.fieldErrors?.email && (
              <p className="text-xs text-destructive">{state.fieldErrors.email}</p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="password">Пароль</Label>
            <Input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              placeholder="Введите пароль"
            />
            {state.fieldErrors?.password && (
              <p className="text-xs text-destructive">
                {state.fieldErrors.password}
              </p>
            )}
          </div>
        </>
      )}

      {showTotp && (
        <>
          <input type="hidden" name="email" value={credentialsRef.current.email} />
          <input type="hidden" name="password" value={credentialsRef.current.password} />
          {!useRecovery && (
            <div className="space-y-1.5">
              <Label htmlFor="totpToken">Код из приложения 2FA</Label>
              <Input
                id="totpToken"
                name="totpToken"
                inputMode="numeric"
                pattern="\d{6}"
                maxLength={6}
                autoComplete="one-time-code"
                autoFocus
                required
                placeholder="000000"
                className="font-mono text-lg tracking-widest"
              />
              {state.fieldErrors?.totpToken && (
                <p className="text-xs text-destructive">
                  {state.fieldErrors.totpToken}
                </p>
              )}
              <div className="flex items-center justify-between pt-1 text-xs">
                <span className="text-muted-foreground">
                  Откройте Google Authenticator / Authy.
                </span>
                <button
                  type="button"
                  onClick={() => setUseRecovery(true)}
                  className="font-medium text-brand hover:underline"
                >
                  Использовать резервный код
                </button>
              </div>
            </div>
          )}
          {useRecovery && (
            <div className="space-y-1.5">
              <Label htmlFor="recoveryCode">Резервный код</Label>
              <Input
                id="recoveryCode"
                name="recoveryCode"
                autoComplete="one-time-code"
                autoFocus
                required
                placeholder="XXXX-XXXX"
                className="font-mono text-base tracking-widest uppercase"
              />
              {state.fieldErrors?.recoveryCode && (
                <p className="text-xs text-destructive">
                  {state.fieldErrors.recoveryCode}
                </p>
              )}
              <div className="flex items-center justify-between gap-2 pt-1 text-xs">
                <span className="text-muted-foreground">
                  Один из 10 кодов, выданных при включении 2FA.
                </span>
                <button
                  type="button"
                  onClick={() => setUseRecovery(false)}
                  className="font-medium text-brand hover:underline"
                >
                  Назад к коду 2FA
                </button>
              </div>
              {/* Last-resort path when both authenticator AND recovery codes
                  are gone. Mirrors GitHub / Google 2FA recovery flows: the
                  account is still recoverable, but only via human-verified
                  identity check by support staff. */}
              <div className="mt-3 rounded-xl border border-border bg-secondary/40 p-3 text-xs leading-snug">
                <p className="font-medium text-foreground">
                  Не помните код и нет резервных?
                </p>
                <p className="mt-1 text-muted-foreground">
                  Напишите в поддержку с email аккаунта — менеджер проверит
                  личность и сбросит 2FA вручную. Это занимает до 24 часов.
                </p>
                <a
                  href={`mailto:shop@vorontsova-agro.ru?subject=${encodeURIComponent(
                    "Сброс 2FA — потерян доступ"
                  )}&body=${encodeURIComponent(
                    "Здравствуйте! Я потерял(а) доступ к приложению-аутентификатору и резервным кодам.\n\nEmail аккаунта: \nИмя на аккаунте: \nПоследние известные действия: \n\nГотов(а) пройти подтверждение личности."
                  )}`}
                  className="mt-2 inline-flex font-medium text-brand hover:underline"
                >
                  Открыть письмо в поддержку →
                </a>
              </div>
            </div>
          )}
        </>
      )}

      <TurnstileWidget enabled={state.challengeRequired === true} />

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
        {pending
          ? "Входим…"
          : showTotp
            ? useRecovery
              ? "Подтвердить резервный код"
              : "Подтвердить код"
            : "Войти"}
      </Button>
    </form>
  );
}
