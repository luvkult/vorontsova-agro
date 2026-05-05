"use client";

import { User2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuthModal } from "@/lib/auth-modal-store";
import { prefetchAuthForms } from "@/lib/prefetch-auth";
import { cn } from "@/lib/utils";

type Props = {
  className?: string;
  label?: string;
  variant?: "icon" | "text";
};

// Pointer-down on a touchscreen and mouse-enter on desktop — both fire
// before the click event, giving the form chunks a head start while the
// pointer is still moving toward the button.
const intentHandlers = {
  onMouseEnter: prefetchAuthForms,
  onTouchStart: prefetchAuthForms,
  onFocus: prefetchAuthForms,
};

export function SignInTrigger({
  className,
  label = "Войти",
  variant = "icon",
}: Props) {
  const open = useAuthModal((s) => s.open);

  if (variant === "text") {
    return (
      <button
        type="button"
        onClick={() => open("sign-in")}
        className={className}
        {...intentHandlers}
      >
        {label}
      </button>
    );
  }

  return (
    <Button
      variant="ghost"
      type="button"
      aria-label={label}
      className={cn(
        "size-11 rounded-full border border-border bg-background hover:bg-muted",
        className
      )}
      onClick={() => open("sign-in")}
      {...intentHandlers}
    >
      <User2 className="size-5" />
    </Button>
  );
}
