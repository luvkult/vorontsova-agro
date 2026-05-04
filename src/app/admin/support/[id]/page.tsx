import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/admin-guard";
import { AdminSupportThread } from "./admin-support-thread";

export default async function AdminSupportTicketPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAdmin();
  const { id } = await params;

  const [ticket, cannedResponses] = await Promise.all([
    db.supportTicket.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, name: true, email: true, phone: true } },
        order: { select: { id: true, number: true, status: true, total: true } },
        messages: { orderBy: { createdAt: "asc" } },
      },
    }),
    db.cannedResponse.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
      take: 9,
    }),
  ]);
  if (!ticket) notFound();

  // Mark as read for admin side.
  if (ticket.unreadByAdmin > 0) {
    await db.supportTicket.update({
      where: { id },
      data: { unreadByAdmin: 0 },
    });
  }

  return (
    <div className="space-y-4">
      <Link
        href="/admin/support"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-3.5" />
        К списку обращений
      </Link>

      <div className="rounded-2xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-heading text-xl font-bold">{ticket.subject}</h1>
            <p className="mt-1 text-xs text-muted-foreground">
              <span className="font-mono">{ticket.number}</span> · создан{" "}
              {new Date(ticket.createdAt).toLocaleString("ru-RU")}
            </p>
          </div>
        </div>
        <div className="mt-3 grid gap-3 text-sm md:grid-cols-2">
          <div>
            <p className="text-xs uppercase tracking-wider text-muted-foreground">Клиент</p>
            <p className="mt-1 font-medium">
              {ticket.user?.name ?? ticket.guestName ?? "Гость"}
            </p>
            <p className="text-xs text-muted-foreground">
              {ticket.user?.email ?? ticket.guestEmail ?? ""}
            </p>
            {ticket.user?.phone && (
              <p className="text-xs text-muted-foreground">{ticket.user.phone}</p>
            )}
          </div>
          {ticket.order && (
            <div>
              <p className="text-xs uppercase tracking-wider text-muted-foreground">
                Связанный заказ
              </p>
              <Link
                href={`/admin/orders/${ticket.order.id}`}
                className="mt-1 inline-flex items-center gap-1 font-medium text-brand hover:underline"
              >
                {ticket.order.number}
                <ExternalLink className="size-3" />
              </Link>
            </div>
          )}
        </div>
      </div>

      <AdminSupportThread
        ticket={{
          id: ticket.id,
          number: ticket.number,
          status: ticket.status,
          priority: ticket.priority,
          messages: ticket.messages.map((m) => ({
            id: m.id,
            role: m.role,
            body: m.body,
            attachmentUrls: m.attachmentUrls,
            createdAt: m.createdAt.toISOString(),
          })),
        }}
        cannedResponses={cannedResponses.map((c) => ({
          id: c.id,
          label: c.label,
          body: c.body,
          slot: c.slot,
        }))}
      />
    </div>
  );
}
