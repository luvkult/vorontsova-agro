import Link from "next/link";
import { CheckCircle2, MailWarning } from "lucide-react";
import { BrandLogo } from "@/components/brand/brand-logo";
import { confirmStockNotifyAction } from "@/app/p/[slug]/actions";

export const metadata = { title: "Подписка подтверждена" };

type Props = { searchParams: Promise<{ token?: string }> };

export default async function ConfirmStockNotifyPage({ searchParams }: Props) {
  const { token } = await searchParams;
  const result = token
    ? await confirmStockNotifyAction(token)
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
                Подписка подтверждена
              </h1>
              <p className="mt-2 text-sm text-muted-foreground">
                Сообщим на email, когда товар появится на складе.
              </p>
              <Link
                href={`/p/${result.productSlug}`}
                className="mt-6 inline-block h-11 rounded-full bg-foreground px-6 text-sm font-medium leading-[44px] text-background transition-colors hover:bg-foreground/90"
              >
                Открыть товар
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
                {result.error}.
              </p>
              <Link
                href="/catalog"
                className="mt-6 inline-block h-11 rounded-full bg-foreground px-6 text-sm font-medium leading-[44px] text-background transition-colors hover:bg-foreground/90"
              >
                В каталог
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
