import Link from "next/link";
import { SignInForm } from "./form";

export const metadata = { title: "Вход" };

export default function SignInPage() {
  return (
    <>
      <h1 className="font-heading text-2xl font-bold tracking-tight">Вход</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Войдите, чтобы видеть свои заказы и оформлять покупки быстрее.
      </p>
      <SignInForm />
      <p className="mt-4 text-center text-sm">
        <Link
          href="/forgot-password"
          className="text-muted-foreground hover:text-foreground hover:underline"
        >
          Забыли пароль?
        </Link>
      </p>
      <p className="mt-6 text-center text-sm text-muted-foreground">
        Нет аккаунта?{" "}
        <Link
          href="/sign-up"
          className="font-medium text-brand hover:underline"
        >
          Зарегистрироваться
        </Link>
      </p>
    </>
  );
}
