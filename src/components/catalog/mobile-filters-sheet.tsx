"use client";

import { SlidersHorizontal } from "lucide-react";
import { cloneElement, isValidElement, useState, type ReactElement } from "react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";

// Mobile filter drawer (Wildberries/Ozon pattern). The inner `<FilterSidebar />`
// stages all changes locally and flushes to the URL only on its own «Применить»
// button — we hook into that via `onApplied` to auto-close the sheet here.
export function MobileFiltersSheet({
  children,
}: {
  children: ReactElement<{ onApplied?: () => void }>;
}) {
  const [open, setOpen] = useState(false);

  const child = isValidElement(children)
    ? cloneElement(children, { onApplied: () => setOpen(false) })
    : children;

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => setOpen(true)}
        className="h-11 gap-2 rounded-full px-4 lg:hidden"
      >
        <SlidersHorizontal className="size-4" />
        Фильтры
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="flex w-full flex-col gap-0 sm:max-w-md">
          <SheetHeader className="border-b border-border">
            <SheetTitle className="font-heading text-lg font-bold">
              Фильтры
            </SheetTitle>
          </SheetHeader>
          <div className="flex-1 overflow-y-auto p-4">{child}</div>
        </SheetContent>
      </Sheet>
    </>
  );
}
