import Link from "next/link";
import { CheckCircle2, MailWarning } from "lucide-react";
import { BrandLogo } from "@/components/brand/brand-logo";
import { verifyEmailAction } from "@/app/(auth)/actions";

export const metadata = { title: "Подтверждение email" };

type Props = { searchParams: Promise<{ token?: string }> };

export default async function VerifyEmailPage({ searchParams }: Props) {
  const { token } = await searchParams;
  const result = token
    ? await verifyEmailAction(token)
    : { ok: false as const, error: "Ссылка повреждена" };

  return (
    <div className="container-page py-10 md:py-16 lg:py-20">
      <div className="mx-auto w-full max-w-md">
        <div className="flex justify-center">
          <BrandLogo size={48} />
        </div>
        <div className="mt-8 rounded-3xl border border-border bg-card p-6 text-center md:p-8">
          {result.ok ? (
            <>
              <div className="mx-auto grid size-14 place-items-center rounded-full bg-success/15 text-success">
                <CheckCircle2 className="size-7" />
              </div>
              <h1 className="mt-4 font-heading text-2xl font-bold tracking-tight">
                Email подтверждён
              </h1>
              <p className="mt-2 text-sm text-muted-foreground">
                Спасибо! Теперь вам доступны все уведомления и рассылки.
              </p>
              <Link
                href="/account"
                className="mt-6 inline-block h-11 rounded-full bg-foreground px-6 text-sm font-medium leading-[44px] text-background transition-colors hover:bg-foreground/90"
              >
                В личный кабинет
              </Link>
            </>
          ) : (
            <>
              <div className="mx-auto grid size-14 place-items-center rounded-full bg-destructive/10 text-destructive">
                <MailWarning className="size-7" />
              </div>
              <h1 className="mt-4 font-heading text-2xl font-bold tracking-tight">
                Не удалось подтвердить
              </h1>
              <p className="mt-2 text-sm text-muted-foreground">
                {result.error}. Запросите новое письмо в личном кабинете.
              </p>
              <Link
                href="/account"
                className="mt-6 inline-block h-11 rounded-full bg-foreground px-6 text-sm font-medium leading-[44px] text-background transition-colors hover:bg-foreground/90"
              >
                В личный кабинет
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
