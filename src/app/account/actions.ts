"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import bcrypt from "bcryptjs";

import { auth, signOut } from "@/auth";
import { db } from "@/lib/db";
import type { NotificationPrefs } from "@/lib/notification-prefs";
import { generateToken } from "@/lib/auth-tokens";
import { sendEmailVerification } from "@/lib/email";
import { rateLimitWithCleanup } from "@/lib/rate-limit";
import { audit } from "@/lib/audit";

export type ActionState = {
  ok?: boolean;
  error?: string;
  fieldErrors?: Record<string, string>;
};

const profileSchema = z.object({
  name: z.string().trim().min(2, "Минимум 2 символа").max(80, "Слишком длинное"),
  phone: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v.replace(/[^\d+]/g, "") : null))
    .refine(
      (v) => v === null || /^\+?7\d{10}$/.test(v),
      { message: "Телефон должен быть в формате +7 (___) ___-__-__" }
    ),
});

export async function updateProfileAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const session = await auth();
  if (!session?.user?.id) return { error: "Требуется вход" };

  const parsed = profileSchema.safeParse({
    name: formData.get("name"),
    phone: formData.get("phone"),
  });
  if (!parsed.success) {
    return {
      error: "Проверьте поля",
      fieldErrors: Object.fromEntries(
        parsed.error.issues.map((i) => [i.path[0], i.message])
      ),
    };
  }

  await db.user.update({
    where: { id: session.user.id },
    data: { name: parsed.data.name, phone: parsed.data.phone },
  });
  revalidatePath("/account");
  return { ok: true };
}

// Per OWASP ASVS: 8+ chars, at least one letter and one digit.
const passwordSchema = z
  .string()
  .min(8, "Минимум 8 символов")
  .regex(/[A-Za-zА-Яа-яЁё]/, "Должна быть хотя бы одна буква")
  .regex(/[0-9]/, "Должна быть хотя бы одна цифра");

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Введите текущий пароль"),
    newPassword: passwordSchema,
    confirmPassword: z.string().min(1, "Повторите новый пароль"),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    path: ["confirmPassword"],
    message: "Пароли не совпадают",
  });

export async function changePasswordAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const session = await auth();
  if (!session?.user?.id) return { error: "Требуется вход" };

  const parsed = changePasswordSchema.safeParse({
    currentPassword: formData.get("currentPassword"),
    newPassword: formData.get("newPassword"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!parsed.success) {
    return {
      error: "Проверьте поля",
      fieldErrors: Object.fromEntries(
        parsed.error.issues.map((i) => [i.path[0], i.message])
      ),
    };
  }

  const user = await db.user.findUnique({ where: { id: session.user.id } });
  if (!user?.passwordHash) return { error: "У аккаунта не установлен пароль" };

  const matches = await bcrypt.compare(
    parsed.data.currentPassword,
    user.passwordHash
  );
  if (!matches) {
    return { fieldErrors: { currentPassword: "Текущий пароль неверный" } };
  }

  // OWASP 2023 cost ≥12 for bcryptjs (JS-impl).
  const newHash = await bcrypt.hash(parsed.data.newPassword, 12);
  await db.user.update({
    where: { id: session.user.id },
    data: {
      passwordHash: newHash,
      // Bumps `passwordChangedAt`; the JWT callback uses this to invalidate
      // tokens issued before the change so other devices get logged out.
      passwordChangedAt: new Date(),
    },
  });
  await audit({ type: "password.changed", userId: session.user.id });
  return { ok: true };
}

const deleteAccountSchema = z.object({
  confirmation: z.string(),
});

// Per FZ-152 art. 14 — user has the right to request data deletion. Cascade
// removes all related rows (sessions, addresses, wishlist, reviews); orders
// are kept anonymised because of accounting law (54-FZ + 6 years retention).
export async function deleteAccountAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const session = await auth();
  if (!session?.user?.id) return { error: "Требуется вход" };

  const parsed = deleteAccountSchema.safeParse({
    confirmation: formData.get("confirmation"),
  });
  if (!parsed.success || parsed.data.confirmation.trim().toUpperCase() !== "УДАЛИТЬ") {
    return {
      fieldErrors: { confirmation: "Введите слово УДАЛИТЬ для подтверждения" },
    };
  }

  // Anonymise orders (accounting must retain them) before user delete cascade.
  await db.order.updateMany({
    where: { userId: session.user.id },
    data: { userId: null },
  });
  await audit({ type: "account.deleted", userId: session.user.id });
  await db.user.delete({ where: { id: session.user.id } });
  await signOut({ redirect: false });
  return { ok: true };
}

export async function resendEmailVerificationAction(): Promise<ActionState> {
  const session = await auth();
  if (!session?.user?.id) return { error: "Требуется вход" };

  // Cap at 3/hour per user to keep the mailbox tidy and the queue cheap.
  const rl = rateLimitWithCleanup(`emailverify:${session.user.id}`, 3, 3600);
  if (!rl.allowed) {
    return {
      error: `Письмо уже отправлено. Попробуйте через ${Math.ceil(rl.resetIn / 60)} мин.`,
    };
  }
  const user = await db.user.findUnique({
    where: { id: session.user.id },
    select: { email: true, name: true, emailVerified: true },
  });
  if (!user) return { error: "Пользователь не найден" };
  if (user.emailVerified) return { ok: true };

  // Invalidate previous outstanding tokens so only the freshest link works.
  await db.emailVerificationRequest.deleteMany({
    where: { userId: session.user.id },
  });
  const { plain, hash } = generateToken();
  await db.emailVerificationRequest.create({
    data: {
      userId: session.user.id,
      tokenHash: hash,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    },
  });
  void sendEmailVerification(user.email, user.name ?? "Здравствуйте", plain);
  return { ok: true };
}

export async function updateNotificationsAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const session = await auth();
  if (!session?.user?.id) return { error: "Требуется вход" };

  const prefs: NotificationPrefs = {
    orderUpdates: formData.get("orderUpdates") === "on",
    promotions: formData.get("promotions") === "on",
    newsletter: formData.get("newsletter") === "on",
    sms: formData.get("sms") === "on",
  };

  await db.user.update({
    where: { id: session.user.id },
    data: { notificationsPrefs: prefs },
  });
  revalidatePath("/account/settings");
  return { ok: true };
}
