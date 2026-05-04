import "server-only";
import { headers } from "next/headers";
import { db } from "@/lib/db";

// Bump when /privacy text changes. Stored alongside each consent so the
// operator can prove which exact version the user agreed to.
export const PRIVACY_POLICY_VERSION = "2026-05-03";

export type ConsentType =
  | "personal_data"
  | "marketing"
  | "cookies_all"
  | "cookies_essential";

export async function logConsent(input: {
  userId?: string | null;
  type: ConsentType;
}) {
  const h = await headers();
  const ip =
    h.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ??
    h.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    h.get("x-real-ip") ??
    null;
  const userAgent = h.get("user-agent") ?? null;
  await db.consent.create({
    data: {
      userId: input.userId ?? null,
      type: input.type,
      version: PRIVACY_POLICY_VERSION,
      ip,
      userAgent,
    },
  });
}
