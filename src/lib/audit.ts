import "server-only";
import { headers } from "next/headers";
import { db } from "@/lib/db";

export type AuditEventType =
  | "signin.success"
  | "signin.fail"
  | "signin.locked"
  | "signin.deactivated"
  | "signup"
  | "signout"
  | "password.changed"
  | "password.reset.requested"
  | "password.reset.completed"
  | "email.verified"
  | "2fa.enabled"
  | "2fa.disabled"
  | "2fa.recovery.regenerated"
  | "account.deleted"
  | "admin.order.status"
  | "admin.order.tracking"
  | "admin.order.cancel"
  | "admin.order.refund"
  | "admin.order.cdek.created"
  | "admin.order.note"
  | "review.submitted"
  | "support.ticket.created"
  | "support.message.sent";

export async function audit(args: {
  type: AuditEventType;
  userId?: string | null;
  actorId?: string | null;
  meta?: Record<string, unknown>;
}) {
  try {
    const h = await headers();
    const ip =
      h.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ??
      h.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      h.get("x-real-ip") ??
      null;
    const userAgent = h.get("user-agent") ?? null;
    await db.auditEvent.create({
      data: {
        type: args.type,
        userId: args.userId ?? null,
        actorId: args.actorId ?? null,
        ip,
        userAgent,
        meta: args.meta ? (args.meta as never) : undefined,
      },
    });
  } catch (e) {
    // Never let audit failures break the user-facing operation.
    console.error("[audit] failed:", e);
  }
}
