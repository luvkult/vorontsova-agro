"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

export function InvoicePrintTrigger() {
  return (
    <Button
      type="button"
      onClick={() => window.print()}
      className="rounded-full bg-foreground text-background hover:bg-foreground/85"
    >
      <Printer className="size-4" />
      Распечатать или сохранить PDF
    </Button>
  );
}
