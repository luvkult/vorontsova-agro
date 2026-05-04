"use client";

import Link from "next/link";
import { useRef } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAuthModal } from "@/lib/auth-modal-store";
import { SignInForm } from "@/app/(auth)/sign-in/form";
import { SignUpForm } from "@/app/(auth)/sign-up/form";

// Forms are imported statically. Lazy `dynamic({ssr:false})` saved bundle
// bytes but introduced a perceptible "frozen" feeling — the user opens the
// modal, sees a skeleton, and can't focus inputs until the chunk finishes
// fetching. Modal forms are user-initiated and fast to mount; bytes don't
// trump interaction-readiness here.

export function AuthModal() {
  const mode = useAuthModal((s) => s.mode);
  const setMode = useAuthModal((s) => s.setMode);
  const close = useAuthModal((s) => s.close);

  // Keep last opened mode rendered while the dialog plays its exit animation —
  // otherwise content disappears immediately on close and the user sees a
  // brief empty box collapsing.
  const lastModeRef = useRef<typeof mode>(null);
  if (mode) lastModeRef.current = mode;
  const renderMode = mode ?? lastModeRef.current;

  const isSignIn = renderMode === "sign-in";
  const isSignUp = renderMode === "sign-up";
  const open = mode !== null;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) close();
      }}
    >
      <DialogContent className="max-w-md p-0 sm:max-w-md">
        <div className="p-6 md:p-8">
          {isSignIn && (
            <>
              <DialogTitle className="font-heading text-2xl font-bold tracking-tight">
                Вход
              </DialogTitle>
              <DialogDescription className="mt-1 text-sm">
                Войдите, чтобы видеть свои заказы и оформлять покупки быстрее.
              </DialogDescription>
              <SignInForm />
              <p className="mt-6 text-center text-sm text-muted-foreground">
                Нет аккаунта?{" "}
                <button
                  type="button"
                  onClick={() => setMode("sign-up")}
                  className="font-medium text-brand hover:underline"
                >
                  Зарегистрироваться
                </button>
              </p>
              <div className="mt-6 rounded-xl bg-secondary/60 p-4 text-xs text-muted-foreground">
                <p className="font-semibold text-foreground">Демо-аккаунты:</p>
                <p className="mt-1">
                  <span className="font-mono">admin@vorontsova-agro.ru</span> /{" "}
                  <span className="font-mono">admin123</span> — администратор
                </p>
                <p>
                  <span className="font-mono">customer@example.com</span> /{" "}
                  <span className="font-mono">customer123</span> — клиент
                </p>
              </div>
            </>
          )}

          {isSignUp && (
            <>
              <DialogTitle className="font-heading text-2xl font-bold tracking-tight">
                Регистрация
              </DialogTitle>
              <DialogDescription className="mt-1 text-sm">
                Создайте аккаунт — копите бонусы и отслеживайте заказы.
              </DialogDescription>
              <SignUpForm />
              <p className="mt-6 text-center text-sm text-muted-foreground">
                Уже есть аккаунт?{" "}
                <button
                  type="button"
                  onClick={() => setMode("sign-in")}
                  className="font-medium text-brand hover:underline"
                >
                  Войти
                </button>
              </p>
              <p className="mt-4 text-center text-xs text-muted-foreground">
                Регистрируясь, вы соглашаетесь с{" "}
                <Link href="/offer" className="underline" onClick={close}>
                  публичной офертой
                </Link>{" "}
                и{" "}
                <Link href="/privacy" className="underline" onClick={close}>
                  политикой конфиденциальности
                </Link>
                .
              </p>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
