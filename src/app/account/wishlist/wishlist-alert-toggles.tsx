"use client";

import { useState, useTransition } from "react";
import { Bell, BellOff } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { updateWishlistAlertsAction } from "@/app/wishlist/actions";
import { cn } from "@/lib/utils";

type Props = {
  itemId: string;
  initialNotifyOnStock: boolean;
  initialNotifyPriceBelow: number | null;
  inStock: boolean;
  basePrice: number;
};

export function WishlistAlertToggles({
  itemId,
  initialNotifyOnStock,
  initialNotifyPriceBelow,
  inStock,
  basePrice,
}: Props) {
  const [stockOn, setStockOn] = useState(initialNotifyOnStock);
  const [priceOn, setPriceOn] = useState(initialNotifyPriceBelow !== null);
  const [pending, startTransition] = useTransition();

  function toggleStock() {
    const next = !stockOn;
    setStockOn(next);
    startTransition(async () => {
      const r = await updateWishlistAlertsAction(itemId, { notifyOnStock: next });
      if (r.error) {
        setStockOn(!next);
        toast.error(r.error);
      } else {
        toast.success(
          next
            ? "Уведомим, когда товар появится"
            : "Уведомление отключено"
        );
      }
    });
  }

  function togglePrice() {
    const next = !priceOn;
    setPriceOn(next);
    // Snapshot the current price as the threshold; when it drops below, alert.
    const threshold = next ? basePrice : null;
    startTransition(async () => {
      const r = await updateWishlistAlertsAction(itemId, {
        notifyPriceBelow: threshold,
      });
      if (r.error) {
        setPriceOn(!next);
        toast.error(r.error);
      } else {
        toast.success(
          next
            ? "Уведомим о снижении цены"
            : "Уведомление о снижении отключено"
        );
      }
    });
  }

  // Full-width pills stacked vertically: each button stretches to the card
  // width so toggling label length never reflows the layout. Stacking
  // avoids horizontal overflow on narrow mobile cells where chip pairs
  // bled past the card edge.
  return (
    <div className="flex flex-col gap-1.5">
      {!inStock && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={toggleStock}
          disabled={pending}
          className={cn(
            "h-8 w-full justify-center gap-1.5 rounded-full px-2 text-xs leading-none transition-colors",
            stockOn && "border-success bg-success/10 text-success"
          )}
        >
          {stockOn ? <Bell className="size-3" /> : <BellOff className="size-3" />}
          <span className="truncate">
            {stockOn ? "Жду на складе" : "Сообщить о наличии"}
          </span>
        </Button>
      )}
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={togglePrice}
        disabled={pending}
        className={cn(
          "h-8 w-full justify-center gap-1.5 rounded-full px-2 text-xs leading-none transition-colors",
          priceOn && "border-ochre bg-ochre/10 text-ochre"
        )}
      >
        {priceOn ? <Bell className="size-3" /> : <BellOff className="size-3" />}
        <span className="truncate">
          {priceOn ? "Жду снижения цены" : "Сообщить о снижении"}
        </span>
      </Button>
    </div>
  );
}
