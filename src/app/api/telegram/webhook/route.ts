import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { db } from "@/lib/db";
import { ADMIN_CHANNEL, publish, ticketChannel } from "@/lib/support";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Telegram bot webhook. When admin replies to a ticket-notification message
// in Telegram with the bot, this fires — we look up the ticket by its number
// (parsed from the original message text) and post the reply as the admin
// user. Set the webhook URL via:
//   curl -F "url=https://vorontsova.renvix.net/api/telegram/webhook?secret=XYZ" \
//        https://api.telegram.org/bot{TOKEN}/setWebhook

type TelegramUpdate = {
  message?: {
    chat?: { id?: number };
    from?: { id?: number; username?: string; first_name?: string };
    text?: string;
    reply_to_message?: { text?: string };
  };
};

function timingEqual(a: string, b: string): boolean {
  const aBuf = Buffer.from(a);
  const bBuf = Buffer.from(b);
  if (aBuf.length !== bBuf.length) return false;
  try {
    return crypto.timingSafeEqual(aBuf, bBuf);
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest) {
  const expectedSecret = process.env.TELEGRAM_WEBHOOK_SECRET;
  // Telegram's setWebhook delivers the secret in the
  // `X-Telegram-Bot-Api-Secret-Token` header. Query-string fallback was
  // removed — query strings leak into nginx access logs and browser history.
  const headerSecret = req.headers.get("x-telegram-bot-api-secret-token") ?? "";
  if (process.env.NODE_ENV === "production" && !expectedSecret) {
    console.warn("[telegram] TELEGRAM_WEBHOOK_SECRET unset in production — refusing webhook");
    return NextResponse.json({ ok: false }, { status: 503 });
  }
  if (expectedSecret && !timingEqual(headerSecret, expectedSecret)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  const expectedChatId = process.env.TELEGRAM_ADMIN_CHAT_ID;
  let update: TelegramUpdate;
  try {
    update = (await req.json()) as TelegramUpdate;
  } catch {
    return NextResponse.json({ ok: true });
  }

  const message = update.message;
  if (!message?.text || !message.reply_to_message?.text) {
    return NextResponse.json({ ok: true, ignored: "no-reply-context" });
  }

  // Restrict relay to the configured admin chat.
  if (
    expectedChatId &&
    String(message.chat?.id ?? "") !== expectedChatId
  ) {
    return NextResponse.json({ ok: true, ignored: "wrong-chat" });
  }

  // Extract ticket number ("SUP-2026-NNNNN") from the parent message body.
  const match = message.reply_to_message.text.match(/SUP-\d{4}-\d{5}/);
  if (!match) {
    return NextResponse.json({ ok: true, ignored: "no-ticket-number" });
  }
  const ticket = await db.supportTicket.findUnique({
    where: { number: match[0] },
  });
  if (!ticket) {
    return NextResponse.json({ ok: true, ignored: "ticket-missing" });
  }

  // Treat the relay as an ADMIN reply. We store telegramMsgId for traceability.
  const created = await db.supportMessage.create({
    data: {
      ticketId: ticket.id,
      role: "ADMIN",
      body: message.text,
      telegramMsgId: String(message.from?.id ?? ""),
    },
  });

  await db.supportTicket.update({
    where: { id: ticket.id },
    data: {
      lastMessageAt: new Date(),
      unreadByCustomer: { increment: 1 },
      unreadByAdmin: 0,
      ...(ticket.status === "OPEN" ? { status: "PENDING" } : {}),
    },
  });

  publish(ticketChannel(ticket.id), { type: "message", message: created });
  publish(ADMIN_CHANNEL, { type: "message", ticketId: ticket.id, message: created });

  return NextResponse.json({ ok: true });
}
