"use client";

import { useRouter, useSearchParams } from "next/navigation";
import {
  useActionState,
  useEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import { ArrowLeft, MailCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PhoneInput } from "@/components/ui/phone-input";
import { useAuthModal } from "@/lib/auth-modal-store";
import { safeNextPath } from "@/lib/safe-redirect";
import { TurnstileWidget, resetTurnstile } from "@/components/auth/turnstile-widget";
import {
  confirmSignUpCodeAction,
  resendSignUpCodeAction,
  signUpAction,
  type AuthState,
} from "../actions";

const initial: AuthState = {};

export function SignUpForm() {
  const [state, action, pending] = useActionState(signUpAction, initial);
  const router = useRouter();
  const searchParams = useSearchParams();

  // Once the server returns `awaitingCode: true` we keep the email + password
  // in client state so the confirm step can also auto-sign-in.
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const passwordRef = useRef<string>("");
  // Refs prevent each toast/navigation from firing twice when
  // `router.refresh()` re-runs the effect with a new searchParams reference.
  const codeSentRef = useRef(false);
  const successHandledRef = useRef(false);

  // Single-use token: any returned error means the previous one is spent.
  useEffect(() => {
    if (state.error || state.fieldErrors) resetTurnstile();
  }, [state]);

  useEffect(() => {
    if (state.awaitingCode && state.emailHint && !codeSentRef.current) {
      codeSentRef.current = true;
      setPendingEmail(state.emailHint);
      toast.success("Код отправлен на почту", {
        description: "Письмо обычно приходит за 10–30 секунд.",
      });
    }
    if (state.ok && !state.awaitingCode && !successHandledRef.current) {
      successHandledRef.current = true;
      toast.success("Добро пожаловать!", {
        description: "Аккаунт создан — мы уже вошли за вас.",
      });
      const wasModalOpen = useAuthModal.getState().mode !== null;
      if (wasModalOpen) {
        useAuthModal.getState().close();
        router.refresh();
      } else {
        router.push(safeNextPath(searchParams.get("next")));
      }
    }
  }, [state, router, searchParams]);

  if (pendingEmail) {
    return (
      <CodeStep
        email={pendingEmail}
        password={passwordRef.current}
        onBack={() => setPendingEmail(null)}
      />
    );
  }

  return (
    <form
      action={(fd) => {
        // Stash the password before the form action consumes it so we can
        // forward it to confirmSignUpCodeAction for auto sign-in.
        passwordRef.current = String(fd.get("password") ?? "");
        return action(fd);
      }}
      className="mt-5 space-y-3"
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="name">Имя</Label>
          <Input id="name" name="name" required placeholder="Иван Иванов" />
          {state.fieldErrors?.name && (
            <p className="text-xs text-destructive">{state.fieldErrors.name}</p>
          )}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="phone">Телефон</Label>
          <PhoneInput id="phone" name="phone" />
          {state.fieldErrors?.phone && (
            <p className="text-xs text-destructive">{state.fieldErrors.phone}</p>
          )}
        </div>
      </div>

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
          autoComplete="new-password"
          required
          placeholder="Не менее 8 символов"
          minLength={8}
        />
        <p className="text-[11px] text-muted-foreground">
          Хотя бы одна буква и одна цифра.
        </p>
        {state.fieldErrors?.password && (
          <p className="text-xs text-destructive">
            {state.fieldErrors.password}
          </p>
        )}
      </div>

      {/* FZ-152 art. 9 cl. 4 (since 2025-09-01) — data-processing consent
          MUST be a separate checkbox from marketing. */}
      <div className="space-y-2 pt-1">
        <label className="flex cursor-pointer items-start gap-2.5 text-[11px] leading-snug">
          <input
            type="checkbox"
            name="consentPersonalData"
            required
            className="mt-0.5 size-3.5 shrink-0 rounded border-border"
          />
          <span>
            Согласен с{" "}
            <a
              href="/privacy"
              target="_blank"
              rel="noopener noreferrer"
              className="underline-offset-2 hover:underline"
            >
              политикой обработки персональных данных
            </a>
            .<span className="text-destructive"> *</span>
          </span>
        </label>
        {state.fieldErrors?.consentPersonalData && (
          <p className="text-xs text-destructive">{state.fieldErrors.consentPersonalData}</p>
        )}
        <label className="flex cursor-pointer items-start gap-2.5 text-[11px] leading-snug text-muted-foreground">
          <input
            type="checkbox"
            name="consentMarketing"
            className="mt-0.5 size-3.5 shrink-0 rounded border-border"
          />
          <span>Получать письма о скидках и новинках (можно отписаться).</span>
        </label>
      </div>

      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          left: "-9999px",
          width: 1,
          height: 1,
          overflow: "hidden",
        }}
      >
        <label htmlFor="honeypot">Не заполняйте это поле</label>
        <input
          id="honeypot"
          name="honeypot"
          type="text"
          tabIndex={-1}
          autoComplete="off"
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
        {pending ? "Отправляем код…" : "Получить код подтверждения"}
      </Button>
    </form>
  );
}

function CodeStep({
  email,
  password,
  onBack,
}: {
  email: string;
  password: string;
  onBack: () => void;
}) {
  const [state, action, pending] = useActionState(
    confirmSignUpCodeAction,
    initial
  );
  const router = useRouter();
  const searchParams = useSearchParams();
  const [resending, startResend] = useTransition();
  const codeRef = useRef<HTMLInputElement>(null);
  const handledRef = useRef(false);

  useEffect(() => {
    codeRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!state.ok || handledRef.current) return;
    handledRef.current = true;
    toast.success("Добро пожаловать!", {
      description: "Email подтверждён, аккаунт создан.",
    });
    const wasModalOpen = useAuthModal.getState().mode !== null;
    if (wasModalOpen) {
      useAuthModal.getState().close();
      router.refresh();
    } else {
      router.push(safeNextPath(searchParams.get("next")));
    }
  }, [state.ok, router, searchParams]);

  function handleResend() {
    startResend(async () => {
      const r = await resendSignUpCodeAction(email);
      if (r.ok) {
        toast.success("Код отправлен заново");
      } else {
        toast.error("Не удалось", { description: r.error });
      }
    });
  }

  return (
    <form action={action} className="mt-6 space-y-5">
      <input type="hidden" name="email" value={email} />
      <input type="hidden" name="password" value={password} />

      <div className="flex items-start gap-3 rounded-2xl border border-border bg-secondary/40 p-4">
        <div className="grid size-9 shrink-0 place-items-center rounded-full bg-ochre/15 text-ochre">
          <MailCheck className="size-4" />
        </div>
        <div className="text-sm">
          <p className="font-medium">Проверьте почту</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Мы отправили 6-значный код на{" "}
            <span className="font-medium text-foreground">{email}</span>.
            Письмо обычно приходит за 10–30 секунд.
          </p>
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="code">Код подтверждения</Label>
        <Input
          ref={codeRef}
          id="code"
          name="code"
          inputMode="numeric"
          pattern="\d{6}"
          maxLength={6}
          autoComplete="one-time-code"
          required
          placeholder="000000"
          className="h-12 text-center font-mono text-2xl tracking-[0.5em]"
        />
        {state.fieldErrors?.code && (
          <p className="text-xs text-destructive">{state.fieldErrors.code}</p>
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
        {pending ? "Проверяем…" : "Подтвердить и войти"}
      </Button>

      <div className="flex items-center justify-between text-xs">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" />
          Изменить email
        </button>
        <button
          type="button"
          onClick={handleResend}
          disabled={resending}
          className="font-medium text-brand hover:underline disabled:opacity-50"
        >
          {resending ? "Отправляем…" : "Отправить код ещё раз"}
        </button>
      </div>
    </form>
  );
}
