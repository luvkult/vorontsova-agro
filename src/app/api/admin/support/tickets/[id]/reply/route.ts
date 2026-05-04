import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { ADMIN_CHANNEL, publish, ticketChannel } from "@/lib/support";
import { audit } from "@/lib/audit";
import { createNotification } from "@/lib/notifications";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const replySchema = z.object({
  body: z.string().trim().min(1).max(4000),
  attachmentUrls: z.array(z.string().url()).max(5).optional(),
  status: z.enum(["OPEN", "PENDING", "RESOLVED"]).optional(),
});

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user || (session.user.role !== "ADMIN" && session.user.role !== "STAFF")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const { id } = await ctx.params;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = replySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Проверьте поля" },
      { status: 400 }
    );
  }
  const data = parsed.data;

  const ticket = await db.supportTicket.findUnique({ where: { id } });
  if (!ticket) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const message = await db.supportMessage.create({
    data: {
      ticketId: id,
      authorId: session.user.id,
      role: "ADMIN",
      body: data.body,
      attachmentUrls: data.attachmentUrls ?? [],
    },
  });

  await db.supportTicket.update({
    where: { id },
    data: {
      lastMessageAt: new Date(),
      unreadByCustomer: { increment: 1 },
      unreadByAdmin: 0,
      assignedToId: ticket.assignedToId ?? session.user.id,
      status: data.status ?? "PENDING",
      ...(data.status === "RESOLVED" ? { resolvedAt: new Date() } : {}),
    },
  });

  publish(ticketChannel(id), { type: "message", message });
  publish(ADMIN_CHANNEL, { type: "message", ticketId: id, message });

  // In-app notification for the customer (in addition to the live SSE
  // event consumed by the support widget). Persisted in `Notification`
  // so it surfaces in /account/notifications even if the customer's
  // browser was closed when the admin replied.
  if (ticket.userId) {
    void createNotification({
      userId: ticket.userId,
      type: "SYSTEM",
      title: `Поддержка ответила (${ticket.number})`,
      body:
        data.body.length > 140 ? data.body.slice(0, 140) + "…" : data.body,
      link: `/account/support/${ticket.id}`,
    });
  }

  await audit({
    type: "support.message.sent",
    actorId: session.user.id,
    meta: { ticketId: id, role: "ADMIN" },
  });

  return NextResponse.json({ message });
}
