"use server";

import { auth } from "@/auth";
import { logConsent } from "@/lib/consent-log";

// Persists the cookie-consent decision to the audit log so the operator can
// later prove the fact of consent (FZ-152 art. 9 cl. 4). Client-side store
// remains the source of truth for UX; this is purely for legal evidence.
export async function logCookieConsentAction(level: "all" | "essential") {
  const session = await auth();
  await logConsent({
    userId: session?.user?.id ?? null,
    type: level === "all" ? "cookies_all" : "cookies_essential",
  });
}
