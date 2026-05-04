import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { ADMIN_CHANNEL, publish, ticketChannel, verifyGuestToken } from "@/lib/support";
import { rateLimitWithCleanup } from "@/lib/rate-limit";
import { audit } from "@/lib/audit";
import { sendAdminMessage, escHtml, isTelegramConfigured } from "@/lib/telegram";
import { SITE } from "@/lib/site";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Restrict attachments to our own S3 origin. A wide-open `url()` would let an
// attacker pass arbitrary URLs that the admin's mail client / ticket UI may
// auto-fetch (privacy leak via referrer, SSRF, etc.).
const S3_ORIGIN = (process.env.S3_PUBLIC_URL || "").replace(/\/+$/, "");
const attachmentUrlSchema = z
  .string()
  .url()
  .refine(
    (u) => !S3_ORIGIN || u.startsWith(S3_ORIGIN + "/"),
    { message: "Аттач должен быть из нашего хранилища" }
  );

const messageSchema = z.object({
  body: z.string().trim().min(1, "Сообщение не может быть пустым").max(4000),
  attachmentUrls: z.array(attachmentUrlSchema).max(5).optional(),
  guestEmail: z.string().email().max(200).optional(),
  guestToken: z.string().trim().min(8).max(80).optional(),
});

async function authorizeTicket(
  ticketId: string,
  userId: string | null,
  guestEmail?: string,
  guestToken?: string
) {
  const ticket = await db.supportTicket.findUnique({
    where: { id: ticketId },
    include: { messages: { orderBy: { createdAt: "asc" } } },
  });
  if (!ticket) return null;
  if (userId && ticket.userId === userId) return ticket;
  if (
    !ticket.userId &&
    ticket.guestEmail &&
    guestEmail &&
    ticket.guestEmail === guestEmail.toLowerCase() &&
    verifyGuestToken(ticketId, guestEmail, guestToken)
  ) {
    return ticket;
  }
  return null;
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const session = await auth();
  const guestEmail = req.nextUrl.searchParams.get("email") || undefined;
  const guestToken = req.nextUrl.searchParams.get("token") || undefined;

  const ticket = await authorizeTicket(id, session?.user?.id ?? null, guestEmail, guestToken);
  if (!ticket) return NextResponse.json({ error: "Not found" }, { status: 404 });

  // Mark customer-side as read if a customer pulled history.
  if (ticket.unreadByCustomer > 0) {
    await db.supportTicket.update({
      where: { id },
      data: { unreadByCustomer: 0 },
    });
  }

  // Narrow the payload — internal fields like priority and unread counters
  // are admin concerns; customers don't need them in their thread view.
  return NextResponse.json({
    ticket: {
      id: ticket.id,
      number: ticket.number,
      subject: ticket.subject,
      status: ticket.status,
      messages: ticket.messages,
    },
  });
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const session = await auth();
  const rlKey = session?.user?.id
    ? `support:msg:user:${session.user.id}`
    : `support:msg:ip:${
        req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
        req.headers.get("x-real-ip") ??
        "unknown"
      }`;
  // 30 messages per minute is plenty for a real conversation; blocks bot spam.
  const rl = rateLimitWithCleanup(rlKey, 30, 60);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Слишком много сообщений подряд. Подождите минуту." },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = messageSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Проверьте поля" },
      { status: 400 }
    );
  }
  const data = parsed.data;

  const ticket = await authorizeTicket(
    id,
    session?.user?.id ?? null,
    data.guestEmail,
    data.guestToken
  );
  if (!ticket) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (ticket.status === "CLOSED") {
    return NextResponse.json({ error: "Тикет закрыт. Создайте новый." }, { status: 409 });
  }

  const message = await db.supportMessage.create({
    data: {
      ticketId: id,
      authorId: session?.user?.id ?? null,
      role: "CUSTOMER",
      body: data.body,
      attachmentUrls: data.attachmentUrls ?? [],
    },
  });
  await db.supportTicket.update({
    where: { id },
    data: {
      lastMessageAt: new Date(),
      unreadByAdmin: { increment: 1 },
      ...(ticket.status === "RESOLVED" ? { status: "OPEN", resolvedAt: null } : {}),
    },
  });

  publish(ticketChannel(id), { type: "message", message });
  publish(ADMIN_CHANNEL, { type: "message", ticketId: id, message });

  await audit({
    type: "support.message.sent",
    userId: session?.user?.id ?? null,
    meta: { ticketId: id, role: "CUSTOMER" },
  });

  if (isTelegramConfigured()) {
    const url = `${SITE.url}/admin/support/${id}`;
    const subject = escHtml(ticket.subject);
    const preview = escHtml(data.body.slice(0, 500));
    await sendAdminMessage(
      `💬 <b>${escHtml(ticket.number)}</b> · ${subject}\n\n${preview}\n\n<a href="${url}">Ответить</a>`
    );
  }

  return NextResponse.json({ message });
}
