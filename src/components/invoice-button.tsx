"use client";

import { useState } from "react";
import { FileDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { downloadInvoice, type InvoiceData } from "@/lib/invoice-pdf";

// Standalone wrapper around `downloadInvoice` so server components can render
// a button without dragging jsPDF into their bundle.
type Props = {
  data: Omit<InvoiceData, "createdAt"> & { createdAt: string };
  className?: string;
  label?: string;
};

export function InvoiceButton({
  data,
  className,
  label = "Скачать накладную (PDF)",
}: Props) {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      type="button"
      variant="outline"
      disabled={busy}
      onClick={() => {
        setBusy(true);
        try {
          downloadInvoice({ ...data, createdAt: new Date(data.createdAt) });
        } finally {
          setBusy(false);
        }
      }}
      className={className ?? "rounded-full"}
    >
      <FileDown className="mr-2 size-4" />
      {label}
    </Button>
  );
}
