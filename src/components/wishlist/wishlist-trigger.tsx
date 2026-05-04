"use client";

import { useRouter } from "next/navigation";
import { Heart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuthModal } from "@/lib/auth-modal-store";
import { cn } from "@/lib/utils";

type Props = {
  className?: string;
  // From server-rendered header so we can decide between modal and full page
  // without a client session round-trip.
  authed: boolean;
};

export function WishlistTrigger({ className, authed }: Props) {
  const router = useRouter();
  const openAuth = useAuthModal((s) => s.open);

  return (
    <Button
      variant="ghost"
      type="button"
      aria-label="Избранное"
      className={cn(
        "size-11 rounded-full border border-border bg-background hover:bg-muted",
        className
      )}
      onClick={() => {
        if (authed) router.push("/account/wishlist");
        else openAuth("sign-in");
      }}
    >
      <Heart className="size-5" />
    </Button>
  );
}
