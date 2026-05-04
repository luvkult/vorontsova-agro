"use server";

import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { generateSecret, verifyToken } from "@/lib/totp";
import { decryptSecret, encryptSecret } from "@/lib/secret-cipher";
import { audit } from "@/lib/audit";
import { generateRecoveryCodeSet } from "@/lib/recovery-codes";

export type TotpState = {
  ok?: boolean;
  error?: string;
  secret?: string;
  // Plaintext recovery codes — returned ONCE, immediately after the user
  // confirms TOTP setup or regenerates the set. Not persisted server-side
  // in plaintext; re-display is impossible.
  recoveryCodes?: string[];
  fieldErrors?: Partial<Record<"currentPassword" | "token", string>>;
};

// Generates a fresh secret and returns it to the UI; the user scans the QR
// code, then submits a code to confirm via `confirmTotpAction`. Requires the
// current password — starting a new setup silently overwrites the previous
// secret, so it counts as a 2FA reset.
export async function startTotpSetupAction(
  formData: FormData
): Promise<TotpState> {
  const reauth = await requireCurrentPassword(formData);
  if (!reauth.ok) {
    return { error: reauth.error, fieldErrors: reauth.fieldErrors };
  }
  const secret = generateSecret();
  // Store provisional secret on the user but keep `totpEnabled = false`. This
  // means setup can resume across page reloads, and the secret only counts
  // once the user proves they can produce a code. The secret is encrypted at
  // rest (AES-256-GCM) — the plain value only travels back to the UI once for
  // QR rendering, never persists in plaintext.
  await db.user.update({
    where: { id: reauth.userId },
    data: { totpSecret: encryptSecret(secret), totpEnabled: false },
  });
  return { ok: true, secret };
}

const confirmSchema = z.object({ token: z.string().regex(/^\d{6}$/, "6 цифр") });

export async function confirmTotpAction(
  _prev: TotpState,
  formData: FormData
): Promise<TotpState> {
  const session = await auth();
  if (!session?.user?.id) return { error: "Требуется вход" };

  const parsed = confirmSchema.safeParse({ token: formData.get("token") });
  if (!parsed.success) {
    return { error: "Введите 6-значный код" };
  }
  const user = await db.user.findUnique({ where: { id: session.user.id } });
  if (!user?.totpSecret) {
    return { error: "Сначала запустите настройку 2FA" };
  }
  const result = verifyToken(
    decryptSecret(user.totpSecret),
    parsed.data.token,
    user.email
  );
  if (!result.ok) return { error: "Неверный код. Попробуйте ещё раз" };

  // Generate the initial set of recovery codes. We persist hashes only;
  // the plaintext flows back to the UI exactly once for the user to save.
  const recovery = generateRecoveryCodeSet();
  await db.user.update({
    where: { id: session.user.id },
    data: {
      totpEnabled: true,
      totpLastUsedCounter: result.counter,
      recoveryCodes: recovery.records,
    },
  });
  await audit({ type: "2fa.enabled", userId: session.user.id });
  revalidatePath("/account/security");
  return { ok: true, recoveryCodes: recovery.plaintext };
}

// Regenerates the user's recovery code set — old codes are revoked. Requires
// password re-auth to prevent a stolen session from rotating codes silently.
export async function regenerateRecoveryCodesAction(
  _prev: TotpState,
  formData: FormData
): Promise<TotpState> {
  const reauth = await requireCurrentPassword(formData);
  if (!reauth.ok) {
    return { error: reauth.error, fieldErrors: reauth.fieldErrors };
  }
  const user = await db.user.findUnique({
    where: { id: reauth.userId },
    select: { totpEnabled: true },
  });
  if (!user?.totpEnabled) {
    return { error: "Сначала включите 2FA" };
  }
  const recovery = generateRecoveryCodeSet();
  await db.user.update({
    where: { id: reauth.userId },
    data: { recoveryCodes: recovery.records },
  });
  await audit({ type: "2fa.recovery.regenerated", userId: reauth.userId });
  revalidatePath("/account/security");
  return { ok: true, recoveryCodes: recovery.plaintext };
}

// Disabling 2FA is a high-impact security change — require the current
// password as a re-auth step, so a stolen session cookie alone cannot weaken
// the account. Same applies to starting a *new* TOTP setup, which silently
// overwrites the previous secret.
async function requireCurrentPassword(formData: FormData): Promise<
  | { ok: true; userId: string }
  | { ok: false; error: string; fieldErrors?: TotpState["fieldErrors"] }
> {
  const session = await auth();
  if (!session?.user?.id) return { ok: false, error: "Требуется вход" };
  const current = String(formData.get("currentPassword") ?? "");
  if (!current) {
    return {
      ok: false,
      error: "Введите текущий пароль",
      fieldErrors: { currentPassword: "Обязательное поле" },
    };
  }
  const user = await db.user.findUnique({
    where: { id: session.user.id },
    select: { passwordHash: true },
  });
  if (!user?.passwordHash) {
    return { ok: false, error: "Пароль не установлен" };
  }
  const ok = await bcrypt.compare(current, user.passwordHash);
  if (!ok) {
    return {
      ok: false,
      error: "Неверный текущий пароль",
      fieldErrors: { currentPassword: "Неверный пароль" },
    };
  }
  return { ok: true, userId: session.user.id };
}

export async function disableTotpAction(
  _prev: TotpState,
  formData: FormData
): Promise<TotpState> {
  const reauth = await requireCurrentPassword(formData);
  if (!reauth.ok) {
    return { error: reauth.error, fieldErrors: reauth.fieldErrors };
  }
  await db.user.update({
    where: { id: reauth.userId },
    data: { totpSecret: null, totpEnabled: false },
  });
  await audit({ type: "2fa.disabled", userId: reauth.userId });
  revalidatePath("/account/security");
  return { ok: true };
}
