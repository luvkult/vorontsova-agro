"use client";

import { useEffect } from "react";
import { useAuthStatus } from "@/lib/auth-status-store";

type Role = "CUSTOMER" | "STAFF" | "ADMIN" | null;

// Bridges the server-rendered session into a client-side flag so leaf
// components (wishlist toggles, support widget) can branch on auth state and
// role without prop drilling or per-page session lookups.
export function AuthStatusSync({
  authed,
  role,
}: {
  authed: boolean;
  role: Role;
}) {
  useEffect(() => {
    useAuthStatus.setState({ authed, role });
  }, [authed, role]);
  return null;
}
