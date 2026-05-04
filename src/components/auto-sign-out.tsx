"use client";

import { useEffect } from "react";
import { signOutAction } from "@/app/(auth)/actions";

// Auto sign-out for stale sessions (e.g. user deleted from DB while JWT is still alive).
// Short delay lets the user read the notice before the server clears the cookie.
export function AutoSignOut({ delayMs = 2000 }: { delayMs?: number }) {
  useEffect(() => {
    const t = setTimeout(() => {
      void signOutAction();
    }, delayMs);
    return () => clearTimeout(t);
  }, [delayMs]);
  return null;
}
