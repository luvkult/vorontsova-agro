import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { CustomerSupportThread } from "./customer-support-thread";

export default async function AccountSupportTicketPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await auth();
  if (!session?.user?.id) redirect("/sign-in");
  const { id } = await params;

  const ticket = await db.supportTicket.findFirst({
    where: { id, userId: session.user.id },
    include: { messages: { orderBy: { createdAt: "asc" } } },
  });
  if (!ticket) notFound();

  if (ticket.unreadByCustomer > 0) {
    await db.supportTicket.update({
      where: { id },
      data: { unreadByCustomer: 0 },
    });
  }

  return (
    <div className="space-y-4">
      <Link href="/account/support" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-3.5" />
        К списку обращений
      </Link>
      <CustomerSupportThread
        ticket={{
          id: ticket.id,
          number: ticket.number,
          subject: ticket.subject,
          status: ticket.status,
          messages: ticket.messages.map((m) => ({
            id: m.id,
            role: m.role,
            body: m.body,
            attachmentUrls: m.attachmentUrls,
            createdAt: m.createdAt.toISOString(),
          })),
        }}
      />
    </div>
  );
}
