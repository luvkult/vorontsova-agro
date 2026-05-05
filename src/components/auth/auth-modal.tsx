"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { useRef } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAuthModal } from "@/lib/auth-modal-store";

// Form bundles (sonner toast lib + Turnstile widget + form fields) are
// split into separate async chunks so the main bundle ships ~80KB
// lighter on every page load. Trigger components (`SignInTrigger`,
// `CheckoutCta`, the auth-required mobile tabs) call `prefetchAuthForms()`
// on hover / touch-start, so by the time the user clicks the chunk is
// already in cache and the form mounts without a perceptible skeleton.
const SignInForm = dynamic(
  () => import("@/app/(auth)/sign-in/form").then((m) => ({ default: m.SignInForm })),
  { loading: () => <FormSkeleton /> }
);
const SignUpForm = dynamic(
  () => import("@/app/(auth)/sign-up/form").then((m) => ({ default: m.SignUpForm })),
  { loading: () => <FormSkeleton /> }
);

function FormSkeleton() {
  return (
    <div className="mt-6 space-y-4" aria-hidden>
      <div className="h-11 animate-pulse rounded-md bg-secondary/60" />
      <div className="h-11 animate-pulse rounded-md bg-secondary/60" />
      <div className="h-11 animate-pulse rounded-full bg-secondary/60" />
    </div>
  );
}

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
      {/* No `max-w-md` on the base — that overrode the DialogContent
          default `max-w-[calc(100%-2rem)]` and removed the 1rem side
          padding on phones narrower than 28rem. Keep the cap only at
          sm and up so mobile screens still breathe at the edges. */}
      <DialogContent className="p-0 sm:max-w-md">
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
            </>
          )}

          {isSignUp && (
            <>
              <DialogTitle className="font-heading text-2xl font-bold tracking-tight">
                Регистрация
              </DialogTitle>
              <DialogDescription className="mt-1 text-sm">
                Создайте аккаунт — оформляйте заказы быстрее и следите за статусом доставки.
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
