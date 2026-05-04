import "server-only";
import { cache } from "react";
import { auth } from "@/auth";

// Dedup `auth()` per request. Without this, RootLayout + SiteHeader + the
// page itself each fire their own session query, multiplying the JWT
// verification + DB lookup cost on every navigation.
export const getSession = cache(async () => auth());
