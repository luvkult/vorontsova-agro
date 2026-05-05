import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { AccountNav } from "./account-nav";

export default async function AccountLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  if (!session?.user) redirect("/sign-in?next=/account");
  // Admins / staff don't use the customer cabinet — their profile and
  // settings live under /admin/account. Without this redirect the
  // mobile "Профиль" tab dumps them on the customer screen with stats
  // (orders count / spend) that are meaningless for staff accounts.
  if (session.user.role === "ADMIN" || session.user.role === "STAFF") {
    redirect("/admin/account");
  }

  return (
    <div className="container-page py-8 md:py-12 lg:py-16 print:py-0">
      <h1 className="font-heading text-3xl font-bold tracking-tight md:text-4xl print:hidden">
        Личный кабинет
      </h1>
      <p className="mt-1 text-sm text-muted-foreground print:hidden">
        {session.user.name ?? session.user.email}
      </p>

      <div className="mt-6 grid min-w-0 gap-6 lg:mt-8 lg:gap-8 lg:grid-cols-[240px_minmax(0,1fr)] print:mt-0 print:block">
        {/* Both grid items get `min-w-0` so the `1fr` track can shrink below
            intrinsic min-content width and so the chip-rail nav (which uses
            `-mx-4` to bleed to screen edges) doesn't push the column wider
            than its track. `overflow-x-clip` on each cell catches any
            remaining accidental bleed (e.g. RecentlyViewed carousel) at the
            cell level, so we never ship a horizontal scrollbar to the page. */}
        <aside className="min-w-0 overflow-x-clip print:hidden">
          <AccountNav />
        </aside>
        <section className="min-h-[60vh] min-w-0 overflow-x-clip">
          {children}
        </section>
      </div>
    </div>
  );
}
