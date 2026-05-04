"use client";

import { Check } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { markAllReadAction } from "./actions";

export function MarkAllReadButton() {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      type="button"
      variant="outline"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          await markAllReadAction();
          toast.success("Все уведомления прочитаны");
        })
      }
      className="rounded-full"
    >
      <Check className="size-4" />
      Прочитать все
    </Button>
  );
}
