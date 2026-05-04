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
  );
}
