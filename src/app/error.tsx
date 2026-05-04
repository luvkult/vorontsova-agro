"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

// Global error boundary — catches any uncaught exception in a route segment
// and presents a calm, branded fallback. Without it Next.js shows raw
// "Application error: a client-side exception has occurred" plus an obscure
// digest, which would leak stack traces in dev.
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // In production Sentry/Telemetry would hook in here; for now console is OK
    // because the message itself never reaches the user.
    console.error("[error.tsx]", error);
  }, [error]);

  return (
    <div className="container-page py-16 md:py-24">
      <div className="mx-auto max-w-md text-center">
        <div className="mx-auto grid size-16 place-items-center rounded-full bg-destructive/10 text-destructive">
          <AlertTriangle className="size-8" />
        </div>
        <h1 className="mt-6 font-heading text-3xl font-bold tracking-tight">
          Что-то пошло не так
        </h1>
        <p className="mt-3 text-sm text-muted-foreground">
          Мы уже знаем об ошибке и разберёмся. Попробуйте обновить страницу или
          вернуться позже. Если проблема повторяется — напишите нам в чат
          поддержки.
        </p>
        {error.digest && (
          <p className="mt-3 text-[11px] text-muted-foreground/70">
            Код инцидента: <span className="font-mono">{error.digest}</span>
          </p>
        )}
        <div className="mt-8 flex flex-wrap items-center justify-center gap-2">
          <Button
            type="button"
            onClick={() => reset()}
            className="rounded-full bg-foreground text-background hover:bg-foreground/85"
          >
            <RotateCcw className="size-4" />
            Попробовать ещё раз
          </Button>
          <Button asChild variant="outline" className="rounded-full">
            <Link href="/">На главную</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
