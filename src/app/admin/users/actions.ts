"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { getSuperAdminEmail } from "@/lib/super-admin";

const setRoleSchema = z.object({
  userId: z.string().min(1),
  role: z.enum(["CUSTOMER", "STAFF", "ADMIN"]),
});

// Role assignment is restricted to the super admin. A regular ADMIN can do
// every other admin operation but cannot escalate privileges — both the
// classic "least privilege" rule and a guard against a stolen ADMIN session
// bootstrapping further admins.
export async function setUserRoleAction(
  raw: unknown
): Promise<{ ok: boolean; error?: string }> {
  const session = await auth();
  const actorEmail = session?.user?.email?.toLowerCase();
  if (!actorEmail || actorEmail !== getSuperAdminEmail()) {
    return { ok: false, error: "Менять роли может только главный администратор" };
  }
  const parsed = setRoleSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "Некорректные параметры" };

  const target = await db.user.findUnique({
    where: { id: parsed.data.userId },
    select: { id: true, email: true, role: true },
  });
  if (!target) return { ok: false, error: "Пользователь не найден" };

  if (target.email.toLowerCase() === getSuperAdminEmail()) {
    return {
      ok: false,
      error: "Нельзя изменять роль главного администратора",
    };
  }
  if (target.role === parsed.data.role) {
    return { ok: true };
  }

  await db.user.update({
    where: { id: target.id },
    data: { role: parsed.data.role },
  });
  await audit({
    type: "admin.order.note",
    userId: target.id,
    actorId: session!.user!.id,
    meta: {
      action: "role.changed",
      from: target.role,
      to: parsed.data.role,
    },
  });
  revalidatePath("/admin/users");
  return { ok: true };
}
