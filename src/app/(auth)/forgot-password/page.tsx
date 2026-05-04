import Link from "next/link";
import { ForgotPasswordForm } from "./form";

export const metadata = { title: "Восстановление пароля" };

export default function ForgotPasswordPage() {
  return (
    <>
      <h1 className="font-heading text-2xl font-bold tracking-tight">
        Восстановление пароля
      </h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Введите email — отправим ссылку для сброса пароля.
      </p>
      <ForgotPasswordForm />
      <p className="mt-6 text-center text-sm text-muted-foreground">
        Вспомнили пароль?{" "}
        <Link
          href="/sign-in"
          className="font-medium text-brand hover:underline"
        >
          Войти
        </Link>
      </p>
    </>
  );
}
