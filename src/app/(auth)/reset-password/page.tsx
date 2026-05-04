import Link from "next/link";
import { ResetPasswordForm } from "./form";

export const metadata = { title: "Новый пароль" };

type Props = { searchParams: Promise<{ token?: string }> };

export default async function ResetPasswordPage({ searchParams }: Props) {
  const { token } = await searchParams;

  if (!token) {
    return (
      <>
        <h1 className="font-heading text-2xl font-bold tracking-tight">
          Ссылка повреждена
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          В адресе нет токена сброса. Запросите новую ссылку.
        </p>
        <p className="mt-6 text-center text-sm">
          <Link
            href="/forgot-password"
            className="font-medium text-brand hover:underline"
          >
            Запросить новую ссылку
          </Link>
        </p>
      </>
    );
  }

  return (
    <>
      <h1 className="font-heading text-2xl font-bold tracking-tight">
        Новый пароль
      </h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Придумайте надёжный пароль — минимум 8 символов, буква и цифра.
      </p>
      <ResetPasswordForm token={token} />
    </>
  );
}
