import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { ADMIN_CHANNEL, publish, ticketChannel } from "@/lib/support";
import { createNotification } from "@/lib/notifications";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  status: z.enum(["OPEN", "PENDING", "RESOLVED", "CLOSED"]),
  priority: z.enum(["LOW", "NORMAL", "HIGH", "URGENT"]).optional(),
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
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Bad input" }, { status: 400 });
  }
  const data = parsed.data;

  const ticket = await db.supportTicket.findUnique({ where: { id } });
  if (!ticket) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const updated = await db.supportTicket.update({
    where: { id },
    data: {
      status: data.status,
      ...(data.priority ? { priority: data.priority } : {}),
      ...(data.status === "RESOLVED" && !ticket.resolvedAt
        ? { resolvedAt: new Date() }
        : {}),
      ...(data.status === "CLOSED" ? { closedAt: new Date() } : {}),
    },
  });

  publish(ticketChannel(id), { type: "status", ticket: updated });
  publish(ADMIN_CHANNEL, { type: "status", ticket: updated });

  // Persist a notification on transitions the customer cares about so it
  // surfaces in /account/notifications even if they were offline. Skip
  // intermediate PENDING/OPEN ticks — those are admin-side state, not
  // something the customer needs to be reminded of.
  if (
    ticket.userId &&
    ticket.status !== data.status &&
    (data.status === "RESOLVED" || data.status === "CLOSED")
  ) {
    void createNotification({
      userId: ticket.userId,
      type: "SYSTEM",
      title:
        data.status === "RESOLVED"
          ? `Тикет ${ticket.number} отмечен как решённый`
          : `Тикет ${ticket.number} закрыт`,
      body:
        data.status === "RESOLVED"
          ? "Если вопрос остался — ответьте в этом тикете и менеджер вернётся."
          : "Тикет переведён в архив. Для нового вопроса откройте чат поддержки.",
      link: `/account/support/${ticket.id}`,
    });
  }

  return NextResponse.json({ ticket: updated });
}
