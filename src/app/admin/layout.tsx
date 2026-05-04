import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { auth } from "@/auth";
import { AdminNav } from "./admin-nav";
import { AdminNotificationListener } from "./admin-notification-listener";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  if (!session?.user) redirect("/sign-in?next=/admin");
  if (session.user.role !== "ADMIN" && session.user.role !== "STAFF") {
    return (
      <div className="container-page flex flex-col items-center py-24 text-center">
        <ShieldAlert className="size-12 text-destructive" />
        <h1 className="mt-4 font-heading text-2xl font-bold">Доступ запрещён</h1>
        <p className="mt-2 max-w-md text-muted-foreground">
          Раздел доступен только администраторам и сотрудникам Воронцова Агро.
        </p>
        <Link
          href="/"
          className="mt-6 text-sm text-brand hover:underline"
        >
          На главную
        </Link>
      </div>
    );
  }

  return (
    <div className="container-page py-8 md:py-12 lg:py-16">
      <AdminNotificationListener />
      <div className="grid min-w-0 gap-6 lg:gap-8 lg:grid-cols-[240px_minmax(0,1fr)]">
        <AdminNav adminName={session.user.name ?? session.user.email ?? ""} />
        <section className="min-w-0 overflow-x-clip">{children}</section>
      </div>
    </div>
  );
}
