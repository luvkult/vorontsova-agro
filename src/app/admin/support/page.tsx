import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin-guard";
import { AdminSupportList } from "./admin-support-list";

export default async function AdminSupportPage() {
  await requireAdmin();
  const tickets = await db.supportTicket.findMany({
    orderBy: [{ status: "asc" }, { lastMessageAt: "desc" }],
    take: 100,
    include: {
      user: { select: { id: true, name: true, email: true } },
      _count: { select: { messages: true } },
    },
  });
  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-heading text-2xl font-bold">Обращения в поддержку</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Live-список из чата и /account/support. Обновляется в реальном времени.
        </p>
      </div>
      <AdminSupportList
        initial={tickets.map((t) => ({
          id: t.id,
          number: t.number,
          subject: t.subject,
          status: t.status,
          priority: t.priority,
          unreadByAdmin: t.unreadByAdmin,
          lastMessageAt: t.lastMessageAt.toISOString(),
          customer: t.user
            ? { name: t.user.name ?? t.user.email, email: t.user.email }
            : { name: t.guestName ?? "Гость", email: t.guestEmail ?? "" },
          messageCount: t._count.messages,
        }))}
      />
    </div>
  );
}
