import { auth } from "@/auth";
import { ADMIN_CHANNEL, sseResponse, subscribe } from "@/lib/support";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const session = await auth();
  if (!session?.user || (session.user.role !== "ADMIN" && session.user.role !== "STAFF")) {
    return new Response("Forbidden", { status: 403 });
  }
  return sseResponse({
    onConnect: (send) => subscribe(ADMIN_CHANNEL, send),
  });
}
