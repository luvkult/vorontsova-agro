import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { ADMIN_CHANNEL, nextTicketNumber, publish, signGuestToken } from "@/lib/support";
import { audit } from "@/lib/audit";
import { rateLimitWithCleanup } from "@/lib/rate-limit";
import { sendAdminMessage, escHtml, isTelegramConfigured } from "@/lib/telegram";
import { SITE } from "@/lib/site";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const S3_ORIGIN = (process.env.S3_PUBLIC_URL || "").replace(/\/+$/, "");
const attachmentUrlSchema = z
  .string()
  .url()
  .refine(
    (u) => !S3_ORIGIN || u.startsWith(S3_ORIGIN + "/"),
    { message: "Аттач должен быть из нашего хранилища" }
  );

const createSchema = z.object({
  subject: z.string().trim().min(2, "Слишком короткая тема").max(200),
  body: z.string().trim().min(2, "Опишите вопрос подробнее").max(4000),
  guestEmail: z.string().email().max(200).optional(),
  guestName: z.string().trim().min(1).max(120).optional(),
  orderNumber: z.string().trim().max(40).optional(),
  attachmentUrls: z.array(attachmentUrlSchema).max(5).optional(),
  // Same set of priority levels as the admin-side select — keeping them
  // identical avoids the "why is LOW admin-only?" inconsistency. Anti-abuse
  // rule below: URGENT requires an order linkage; otherwise it gets
  // downgraded to HIGH so the queue isn't flooded with self-tagged urgents.
  priority: z.enum(["LOW", "NORMAL", "HIGH", "URGENT"]).optional(),
});

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ tickets: [] });
  }
  const tickets = await db.supportTicket.findMany({
    where: { userId: session.user.id },
    orderBy: { lastMessageAt: "desc" },
    select: {
      id: true,
      number: true,
      subject: true,
      status: true,
      priority: true,
      unreadByCustomer: true,
      lastMessageAt: true,
      orderId: true,
      createdAt: true,
    },
    take: 50,
  });
  return NextResponse.json({ tickets });
}

export async function POST(req: NextRequest) {
  const session = await auth();
  // Rate limit ticket creation: 5 per hour per identity (userId or IP) —
  // generous for legit users, blocks scripted spam.
  const rlKey = session?.user?.id
    ? `support:ticket:user:${session.user.id}`
    : `support:ticket:ip:${
        req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
        req.headers.get("x-real-ip") ??
        "unknown"
      }`;
  const rl = rateLimitWithCleanup(rlKey, 5, 3600);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Слишком много обращений. Попробуйте через ${Math.ceil(rl.resetIn / 60)} мин.` },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Проверьте поля" },
      { status: 400 }
    );
  }
  const data = parsed.data;

  // Guest must provide email; authenticated user keeps their session id.
  if (!session?.user?.id && !data.guestEmail) {
    return NextResponse.json(
      { error: "Укажите email, чтобы мы могли ответить" },
      { status: 400 }
    );
  }

  // Optional order linking — only allowed if the order belongs to this user.
  let orderId: string | undefined;
  if (data.orderNumber) {
    const order = await db.order.findFirst({
      where: {
        number: data.orderNumber,
        ...(session?.user?.id
          ? { userId: session.user.id }
          : { guestEmail: data.guestEmail }),
      },
      select: { id: true },
    });
    orderId = order?.id;
  }

  const number = await nextTicketNumber();
  const guestEmailLower = data.guestEmail?.toLowerCase();
  // URGENT requires an attached order — otherwise downgrade so admins aren't
  // flooded with self-flagged "very urgent" general questions.
  const requestedPriority = data.priority ?? "NORMAL";
  const priority =
    requestedPriority === "URGENT" && !orderId ? "HIGH" : requestedPriority;
  const ticket = await db.supportTicket.create({
    data: {
      number,
      userId: session?.user?.id,
      guestEmail: session?.user?.id ? undefined : guestEmailLower,
      guestName: session?.user?.id ? undefined : data.guestName,
      subject: data.subject,
      orderId,
      status: "OPEN",
      priority,
      lastMessageAt: new Date(),
      unreadByAdmin: 1,
      unreadByCustomer: 0,
      messages: {
        create: {
          authorId: session?.user?.id ?? null,
          role: "CUSTOMER",
          body: data.body,
          attachmentUrls: data.attachmentUrls ?? [],
        },
      },
    },
    include: { messages: { orderBy: { createdAt: "asc" } } },
  });
  // HMAC-signed token for guest-only flows. Auth users authenticate via cookie
  // session, so they don't need it. Token returned ONCE here — client stashes
  // it in localStorage alongside ticketId.
  const guestToken =
    !session?.user?.id && guestEmailLower
      ? signGuestToken(ticket.id, guestEmailLower)
      : undefined;

  // Notify admin: SSE + Telegram (optional).
  publish(ADMIN_CHANNEL, { type: "ticket.created", ticket });
  await audit({
    type: "support.ticket.created",
    userId: session?.user?.id ?? null,
    meta: { ticketId: ticket.id, number },
  });

  if (isTelegramConfigured()) {
    const author = session?.user?.id
      ? `<a href="${SITE.url}/admin/support/${ticket.id}">${escHtml(ticket.number)}</a> (клиент)`
      : `<b>${escHtml(data.guestName || data.guestEmail || "Гость")}</b>`;
    const subject = escHtml(ticket.subject);
    const preview = escHtml(data.body.slice(0, 500));
    const url = `${SITE.url}/admin/support/${ticket.id}`;
    await sendAdminMessage(
      `🆘 <b>Новый тикет</b>\n${author}\n<b>${subject}</b>\n\n${preview}\n\n<a href="${url}">Открыть в админке</a>`
    );
  }

  return NextResponse.json({ ticket, guestToken });
}
