import "server-only";
import { auth } from "@/auth";

// "Super admin" is a single privileged account that owns role assignment —
// it's the only role that can promote regular users to ADMIN / STAFF or
// demote them back to CUSTOMER. Non-super admins keep full access to every
// other admin function (orders, products, support, etc.) but cannot grant
// themselves or others elevated roles. Pattern matches Shopify (account
// owner) / Stripe (root user) / GitHub (org owner).
//
// Resolved from `SUPER_ADMIN_EMAIL` env var with the seeded demo admin
// (`admin@vorontsova-agro.ru`) as the dev fallback so local CRUD works
// without extra setup.
export function getSuperAdminEmail(): string {
  return (
    process.env.SUPER_ADMIN_EMAIL ?? "admin@vorontsova-agro.ru"
  ).toLowerCase();
}

export async function isCurrentUserSuperAdmin(): Promise<boolean> {
  const session = await auth();
  const email = session?.user?.email?.toLowerCase();
  if (!email) return false;
  return email === getSuperAdminEmail();
}
