"use client";

import { useEffect, useState } from "react";
import { MessageCircle } from "lucide-react";
import { useSupport } from "@/components/support/support-store";
import { useAuthStatus } from "@/lib/auth-status-store";
import { cn } from "@/lib/utils";

// Inline support trigger meant for the mobile top bar — opens the same chat
// panel as the desktop FAB. Keeps the bottom-right corner free of collisions
// with the cookie banner / bottom-nav on small screens.
export function SupportTrigger({ className }: { className?: string }) {
  const open = useSupport((s) => s.open);
  const unread = useSupport((s) => s.unread);
  const role = useAuthStatus((s) => s.role);
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);

  // Same rationale as SupportWidget: staff use /admin/support, not the
  // customer chat trigger.
  if (role === "ADMIN" || role === "STAFF") return null;

  return (
    <button
      type="button"
      onClick={open}
      aria-label="Открыть чат поддержки"
      className={cn(
        "relative inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-medium text-foreground/85 transition-colors hover:bg-secondary hover:text-foreground",
        className
      )}
    >
      <MessageCircle className="size-3.5" />
      <span>Чат</span>
      {hydrated && unread > 0 && (
        <span className="grid h-4 min-w-4 place-items-center rounded-full bg-red-600 px-1 text-[9px] font-bold text-white">
          {unread > 9 ? "9+" : unread}
        </span>
      )}
    </button>
  );
}
