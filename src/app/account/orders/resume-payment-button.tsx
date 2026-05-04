"use client";

import { useTransition } from "react";
import { CreditCard } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { resumePaymentAction } from "./actions";

// "Pay again" CTA for orders stuck in PENDING + paymentStatus=pending —
// covers webhook misfires, customer dropping the YooKassa redirect, or just
// trying a different card. Calls server action which redirects to a fresh
// YooKassa confirmation URL (idempotent for 24h via Idempotence-Key).
export function ResumePaymentButton({ orderNumber }: { orderNumber: string }) {
  const [pending, startTransition] = useTransition();

  function handle() {
    startTransition(async () => {
      const r = await resumePaymentAction(orderNumber);
      if (r?.error) toast.error(r.error);
    });
  }

  return (
    <Button
      type="button"
      onClick={handle}
      disabled={pending}
      className="h-11 gap-2 rounded-full bg-foreground text-background hover:bg-foreground/85"
    >
      <CreditCard className="size-4" />
      {pending ? "Перенаправляем…" : "Оплатить заказ"}
    </Button>
  );
}
