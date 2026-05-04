import "server-only";
import { redirect } from "next/navigation";
import { auth } from "@/auth";

// In Next.js App Router, layouts and child pages render in parallel for
// streaming. A guard placed only in `admin/layout.tsx` will not stop the
// child page's DB queries from firing — admin PII can leak into the stream
// before the layout's redirect resolves. Each admin page should call this
// helper before its first DB read.
export async function requireAdmin() {
  const session = await auth();
  if (!session?.user) redirect("/sign-in?next=/admin");
  if (session.user.role !== "ADMIN" && session.user.role !== "STAFF") {
    redirect("/");
  }
  return session;
}

export async function requireAdminRole() {
  const session = await auth();
  if (!session?.user) redirect("/sign-in?next=/admin");
  if (session.user.role !== "ADMIN") {
    redirect("/admin");
  }
  return session;
}
