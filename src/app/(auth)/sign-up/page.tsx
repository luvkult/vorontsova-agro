import Link from "next/link";
import { SignUpForm } from "./form";

export const metadata = { title: "Регистрация" };

export default function SignUpPage() {
  return (
    <>
      <h1 className="font-heading text-2xl font-bold tracking-tight">
        Регистрация
      </h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Создайте аккаунт — оформляйте заказы быстрее и следите за статусом доставки.
      </p>
      <SignUpForm />
      <p className="mt-6 text-center text-sm text-muted-foreground">
        Уже есть аккаунт?{" "}
        <Link
          href="/sign-in"
          className="font-medium text-brand hover:underline"
        >
          Войти
        </Link>
      </p>
      <p className="mt-4 text-center text-xs text-muted-foreground">
        Регистрируясь, вы соглашаетесь с{" "}
        <Link href="/offer" className="underline">
          публичной офертой
        </Link>{" "}
        и{" "}
        <Link href="/privacy" className="underline">
          политикой конфиденциальности
        </Link>
        .
      </p>
    </>
  );
}
