import { NextRequest } from "next/server";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { sseResponse, subscribe, ticketChannel, verifyGuestToken } from "@/lib/support";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const session = await auth();
  const guestEmail = req.nextUrl.searchParams.get("email") || undefined;
  const guestToken = req.nextUrl.searchParams.get("token") || undefined;

  const ticket = await db.supportTicket.findUnique({
    where: { id },
    select: { userId: true, guestEmail: true },
  });
  if (!ticket) return new Response("Not found", { status: 404 });

  const isOwnerSession = !!(session?.user?.id && ticket.userId === session.user.id);
  const isAdmin = session?.user?.role === "ADMIN" || session?.user?.role === "STAFF";
  const isOwnerGuest =
    !ticket.userId &&
    !!guestEmail &&
    ticket.guestEmail === guestEmail.toLowerCase() &&
    verifyGuestToken(id, guestEmail, guestToken);

  if (!isOwnerSession && !isAdmin && !isOwnerGuest) {
    return new Response("Forbidden", { status: 403 });
  }

  return sseResponse({
    onConnect: (send) => subscribe(ticketChannel(id), send),
  });
}
