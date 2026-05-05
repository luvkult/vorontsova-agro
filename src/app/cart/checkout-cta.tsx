"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAuthModal } from "@/lib/auth-modal-store";
import { useAuthStatus } from "@/lib/auth-status-store";
import { prefetchAuthForms } from "@/lib/prefetch-auth";

// Guest-checkout gate: opens the auth modal with nextUrl="/checkout"
// instead of navigating to a standalone /sign-in page. Admin/staff are
// blocked here — they can browse but should not place orders against
// their own role (would distort sales metrics + bypass cashier flow).
export function CheckoutCta() {
  const router = useRouter();
  const authed = useAuthStatus((s) => s.authed);
  const role = useAuthStatus((s) => s.role);

  const handleClick = () => {
    if (!authed) {
      useAuthModal.getState().open("sign-in", "/checkout");
      return;
    }
    if (role === "ADMIN" || role === "STAFF") {
      toast.error("Сотрудникам нельзя оформлять заказ", {
        description: "Используйте обычный аккаунт покупателя.",
      });
      return;
    }
    router.push("/checkout");
  };

  return (
    <Button
      onClick={handleClick}
      onMouseEnter={authed ? undefined : prefetchAuthForms}
      onTouchStart={authed ? undefined : prefetchAuthForms}
      className="mt-5 h-12 w-full rounded-full bg-foreground text-background hover:bg-foreground/90"
    >
      Оформить заказ
    </Button>
  );
}
