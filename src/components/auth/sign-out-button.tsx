"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { toast } from "sonner";
import { signOutAction } from "@/app/(auth)/actions";

type Props = {
  className?: string;
  onAfterSignOut?: () => void;
};

export function SignOutButton({ className, onAfterSignOut }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function handleSignOut() {
    startTransition(async () => {
      await signOutAction();
      onAfterSignOut?.();
      toast.success("Вы вышли из аккаунта", {
        description: "Возвращайтесь скорее — заказы и избранное на месте.",
      });
      router.push("/");
      router.refresh();
    });
  }

  return (
    <button
      type="button"
      onClick={handleSignOut}
      disabled={pending}
      className={
        className ??
        "flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm text-destructive transition-colors hover:bg-destructive/5 disabled:opacity-60"
      }
    >
      <LogOut className="size-4" />
      {pending ? "Выходим…" : "Выйти"}
    </button>
  );
}
