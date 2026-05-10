"use server";

import { headers } from "next/headers";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { AuthError } from "next-auth";

import { db } from "@/lib/db";
import { signIn, signOut } from "@/auth";
import { rateLimitWithCleanup } from "@/lib/rate-limit";
import { logConsent } from "@/lib/consent-log";
import { generateToken, hashToken } from "@/lib/auth-tokens";
import { sendPasswordReset, sendVerificationCode, sendWelcomeEmail } from "@/lib/email";
import { createNotification } from "@/lib/notifications";
import { ADMIN_CHANNEL, publish } from "@/lib/support";
import { audit } from "@/lib/audit";
import { verifyTurnstileToken } from "@/lib/turnstile";
import { randomInt } from "node:crypto";

export type AuthState = {
  ok?: boolean;
  error?: string;
  totpRequired?: boolean;
  challengeRequired?: boolean;
  awaitingCode?: boolean;
  emailHint?: string;
  fieldErrors?: Partial<
    Record<
      | "email"
      | "password"
      | "name"
      | "phone"
      | "totpToken"
      | "code"
      | "recoveryCode"
      | "consentPersonalData"
      | "consentMarketing",
      string
    >
  >;
  // Echoed-back submitted values so the client can re-populate inputs after
  // a validation error without the user losing what they typed. NEVER
  // includes password — it stays out of state to avoid being serialized
  // into client-visible state objects or React DevTools.
  values?: {
    name?: string;
    email?: string;
    phone?: string;
  };
};

// Per OWASP ASVS L1: 8+ chars, at least one letter and one digit.
const passwordSchema = z
  .string()
  .min(8, "Минимум 8 символов")
  .regex(/[A-Za-zА-Яа-яЁё]/, "Должна быть хотя бы одна буква")
  .regex(/[0-9]/, "Должна быть хотя бы одна цифра");

// FormData.get() returns string|File|null. Coerce nullish → "" so required
// fields produce the proper «введите …» message and optional ones don't
// blow up with the default «expected string, received null».
const fromFormData = z.preprocess(
  (v) => (v === null || v === undefined ? "" : v),
  z.string(),
);
const fromFormDataOptional = z.preprocess(
  (v) => (v === null || v === undefined || v === "" ? undefined : v),
  z.string().optional(),
);

const signInSchema = z.object({
  email: fromFormData.pipe(z.string().email("Введите корректный email")),
  password: fromFormData.pipe(z.string().min(1, "Введите пароль")),
  totpToken: fromFormDataOptional,
  recoveryCode: fromFormDataOptional,
});

// Russian mobile in international form. Accepts the masked variant
// `+7 (912) 345-67-89` typed via PhoneInput as well as a raw `+79123456789`.
// Strips formatting before pattern check so the regex stays simple.
const phoneSchema = z.preprocess(
  (v) => {
    // null (field absent) / "" (empty input) / "+7" (placeholder echo) → undefined
    if (v === null || v === undefined) return undefined;
    if (typeof v !== "string") return v;
    const cleaned = v.replace(/[^\d+]/g, "");
    if (cleaned === "" || cleaned === "+" || cleaned === "+7") return undefined;
    return cleaned;
  },
  z
    .string()
    .optional()
    .refine(
      (v) => !v || /^\+?7\d{10}$/.test(v),
      "Телефон должен быть в формате +7 (___) ___-__-__"
    ),
);

// Unchecked checkboxes return null from FormData.get(); coerce to "" so the
// schema's custom message wins over zod's default «expected string, got null».
const checkboxOn = z.preprocess(
  (v) => (v === null || v === undefined ? "" : v),
  z.literal("on", { message: "Без согласия на обработку персональных данных регистрация невозможна" }),
);

const signUpSchema = z.object({
  name: fromFormData.pipe(z.string().trim().min(2, "Минимум 2 символа")),
  email: fromFormData.pipe(z.string().email("Введите корректный email")),
  password: fromFormData.pipe(passwordSchema),
  phone: phoneSchema,
  // FZ-152 art. 9 cl. 4 — explicit, separate consent required.
  consentPersonalData: checkboxOn,
  consentMarketing: z.preprocess(
    (v) => (v === null || v === undefined ? "" : v),
    z.string().transform((v) => v === "on"),
  ),
  // Honeypot: hidden field that only bots fill in.
  honeypot: z.preprocess(
    (v) => (v === null || v === undefined ? "" : v),
    z.string().max(0, "Bot detected"),
  ),
});

async function getClientIp(): Promise<string> {
  const h = await headers();
  // Prefer Vercel's signed proxy header so a forged `x-forwarded-for` cannot
  // bypass per-IP rate-limits.
  const vercel = h.get("x-vercel-forwarded-for");
  if (vercel) return vercel.split(",")[0]!.trim();
  return (
    h.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    h.get("x-real-ip") ??
    "unknown"
  );
}

// Track recent failures per (ip, email) so we can demand a Turnstile after
// a couple of typos — adaptive challenge that doesn't punish normal users.
// Bumped only on actual sign-in failure, not on every form submit.
const SIGNIN_FAIL_THRESHOLD = 2;
const SIGNIN_FAIL_WINDOW_MS = 10 * 60 * 1000;
const signInFailMap = new Map<string, { count: number; resetAt: number }>();

// Pulls the user-typed values out of FormData so failure responses can
// echo them back to the client. Strips password (security) and honeypot.
function echoSignUp(fd: FormData) {
  return {
    name: String(fd.get("name") ?? ""),
    email: String(fd.get("email") ?? ""),
    phone: String(fd.get("phone") ?? ""),
  };
}
function echoSignIn(fd: FormData) {
  return { email: String(fd.get("email") ?? "") };
}

function failKey(ip: string, email: string) {
  return `${ip}|${email}`;
}
function recentSignInFails(ip: string, email: string): number {
  const entry = signInFailMap.get(failKey(ip, email));
  if (!entry || entry.resetAt <= Date.now()) return 0;
  return entry.count;
}
function recordSignInFail(ip: string, email: string) {
  const key = failKey(ip, email);
  const now = Date.now();
  const entry = signInFailMap.get(key);
  if (!entry || entry.resetAt <= now) {
    signInFailMap.set(key, { count: 1, resetAt: now + SIGNIN_FAIL_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}
function clearSignInFails(ip: string, email: string) {
  signInFailMap.delete(failKey(ip, email));
}

export async function signInAction(
  _prev: AuthState,
  formData: FormData
): Promise<AuthState> {
  const ip = await getClientIp();
  const email = String(formData.get("email") ?? "").toLowerCase();
  const echo = echoSignIn(formData);
  const rl = rateLimitWithCleanup(`signin:${ip}:${email}`, 5, 300);
  if (!rl.allowed) {
    return {
      error: `Слишком много попыток. Попробуйте через ${Math.ceil(rl.resetIn / 60)} мин.`,
      values: echo,
    };
  }

  const needsChallenge =
    recentSignInFails(ip, email) >= SIGNIN_FAIL_THRESHOLD;
  if (needsChallenge) {
    const turnstile = await verifyTurnstileToken(
      String(formData.get("cf-turnstile-response") ?? "") || null,
      ip
    );
    if (!turnstile.ok) {
      return {
        challengeRequired: true,
        error: turnstile.reason ?? "Подтвердите, что вы не робот",
        values: echo,
      };
    }
  }

  const parsed = signInSchema.safeParse({
    email,
    password: formData.get("password"),
    totpToken: formData.get("totpToken") ?? undefined,
    recoveryCode: formData.get("recoveryCode") ?? undefined,
  });
  if (!parsed.success) {
    const fieldErrors = Object.fromEntries(
      parsed.error.issues.map((i) => [String(i.path[0]), i.message])
    );
    const errorList = Object.values(fieldErrors).filter(Boolean);
    return {
      error:
        errorList.length === 1
          ? errorList[0]
          : `Проверьте поля: ${errorList.join(" · ")}`,
      fieldErrors,
      challengeRequired: needsChallenge,
      values: echo,
    };
  }
  try {
    await signIn("credentials", {
      email: parsed.data.email,
      password: parsed.data.password,
      totpToken: parsed.data.totpToken ?? "",
      recoveryCode: parsed.data.recoveryCode ?? "",
      redirect: false,
    });
  } catch (e) {
    if (e instanceof AuthError) {
      // Auth.js wraps thrown error message in a CallbackRouteError; surface our
      // sentinel signals so the form switches to the TOTP step.
      const cause =
        (e as unknown as { cause?: { err?: { message?: string } } }).cause?.err
          ?.message ?? "";
      if (cause === "TOTP_REQUIRED") {
        return { totpRequired: true, values: echo };
      }
      if (cause === "TOTP_INVALID") {
        return {
          totpRequired: true,
          fieldErrors: { totpToken: "Неверный код. Попробуйте ещё раз" },
          values: echo,
        };
      }
      if (cause === "RECOVERY_INVALID") {
        return {
          totpRequired: true,
          fieldErrors: {
            recoveryCode: "Резервный код неверен или уже использован",
          },
          values: echo,
        };
      }
      if (cause === "ACCOUNT_DEACTIVATED") {
        await audit({ type: "signin.deactivated", meta: { email } });
        return {
          error:
            "Доступ к этому аккаунту ограничен. Свяжитесь с поддержкой, если это ошибка.",
          values: echo,
        };
      }
      if (cause === "ACCOUNT_LOCKED") {
        await audit({ type: "signin.locked", meta: { email } });
        return {
          error:
            "Аккаунт временно заблокирован после слишком многих неудачных попыток. Попробуйте через 15 минут или восстановите пароль.",
          values: echo,
        };
      }
      await audit({ type: "signin.fail", meta: { email } });
      recordSignInFail(ip, email);
      return {
        error:
          e.type === "CredentialsSignin"
            ? "Неверный email или пароль"
            : "Не удалось войти. Попробуйте позже.",
        challengeRequired:
          recentSignInFails(ip, email) >= SIGNIN_FAIL_THRESHOLD,
        values: echo,
      };
    }
    // Non-AuthError exceptions must not leak as a thrown server-action —
    // the client form would stay in pending state with no error displayed.
    // Surface a generic message + log so the form unfreezes.
    console.error("[signin] unexpected error:", e);
    return { error: "Не удалось войти. Попробуйте позже.", values: echo };
  }
  clearSignInFails(ip, email);
  await audit({ type: "signin.success", meta: { email } });
  // Don't redirect here — the client form closes the auth modal on `ok` and
  // calls router.refresh() so the new session propagates without forcing
  // navigation away from where the user was.
  return { ok: true };
}

export async function signUpAction(
  _prev: AuthState,
  formData: FormData
): Promise<AuthState> {
  const ip = await getClientIp();
  const echo = echoSignUp(formData);
  const burst = rateLimitWithCleanup(`signup:${ip}`, 3, 600);
  if (!burst.allowed) {
    return {
      error: `Слишком много регистраций. Попробуйте через ${Math.ceil(burst.resetIn / 60)} мин.`,
      values: echo,
    };
  }
  const daily = rateLimitWithCleanup(`signup-daily:${ip}`, 10, 86400);
  if (!daily.allowed) {
    return {
      error:
        "С этого IP уже зарегистрировано много аккаунтов сегодня. Если вы человек — подождите сутки или напишите в поддержку.",
      values: echo,
    };
  }
  const turnstile = await verifyTurnstileToken(
    String(formData.get("cf-turnstile-response") ?? "") || null,
    ip
  );
  if (!turnstile.ok) {
    return { error: turnstile.reason ?? "Капча не пройдена", values: echo };
  }

  const parsed = signUpSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
    phone: formData.get("phone"),
    consentPersonalData: formData.get("consentPersonalData"),
    consentMarketing: formData.get("consentMarketing"),
    honeypot: formData.get("honeypot"),
  });
  if (!parsed.success) {
    if (parsed.error.issues.some((i) => i.path[0] === "honeypot")) {
      return { error: "Не удалось создать аккаунт" };
    }
    const fieldErrors = Object.fromEntries(
      parsed.error.issues
        .filter((i) => i.path[0] !== "honeypot")
        .map((i) => [String(i.path[0]), i.message])
    );
    // Surface the actual reason in the top alert so a user with a bad
    // field that doesn't have inline error rendering still sees what to fix.
    const errorList = Object.values(fieldErrors).filter(Boolean);
    return {
      error:
        errorList.length === 1
          ? errorList[0]
          : `Проверьте поля: ${errorList.join(" · ")}`,
      fieldErrors,
      values: echo,
    };
  }
  const { name, email, password, phone, consentMarketing } = parsed.data;
  const existing = await db.user.findUnique({ where: { email } });
  if (existing) {
    return {
      error: "Пользователь с таким email уже существует",
      fieldErrors: { email: "Email занят" },
      values: echo,
    };
  }
  // OWASP 2023 recommends bcrypt cost ≥12 (bcryptjs JS-impl is ~2.5× slower
  // than native bcrypt, so 12 here is comparable to native ~10).
  const passwordHash = await bcrypt.hash(password, 12);

  // Two-step sign-up: stash credentials in PendingRegistration, email a code,
  // create the actual User row only after the code is confirmed. This avoids
  // the worst case where a typo in the email leaves a real account stuck on
  // the wrong address.
  const code = randomInt(0, 1_000_000).toString().padStart(6, "0");
  const codeHash = hashToken(code);
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

  await db.pendingRegistration.upsert({
    where: { email },
    update: {
      name,
      passwordHash,
      phone: phone || null,
      consentMarketing,
      codeHash,
      attempts: 0,
      expiresAt,
    },
    create: {
      email,
      name,
      passwordHash,
      phone: phone || null,
      consentMarketing,
      codeHash,
      expiresAt,
    },
  });

  await sendVerificationCode(email, name, code);
  return { ok: true, awaitingCode: true, emailHint: email };
}

const confirmCodeSchema = z.object({
  email: z.string().email(),
  code: z.string().regex(/^\d{6}$/, "Код — 6 цифр"),
});

// Step 2 of sign-up. Validates the 6-digit code, promotes the pending row
// to a real User, and signs the user in. Tracks attempts to block brute-force.
export async function confirmSignUpCodeAction(
  _prev: AuthState,
  formData: FormData
): Promise<AuthState> {
  const ip = await getClientIp();
  const rl = rateLimitWithCleanup(`signup-code:${ip}`, 10, 600);
  if (!rl.allowed) {
    return {
      error: `Слишком много попыток. Подождите ${Math.ceil(rl.resetIn / 60)} мин.`,
      awaitingCode: true,
    };
  }
  const parsed = confirmCodeSchema.safeParse({
    email: String(formData.get("email") ?? "").toLowerCase(),
    code: String(formData.get("code") ?? "").replace(/\s/g, ""),
  });
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Проверьте код",
      awaitingCode: true,
      fieldErrors: { code: "6 цифр" },
      emailHint: String(formData.get("email") ?? ""),
    };
  }
  const { email, code } = parsed.data;

  const pending = await db.pendingRegistration.findUnique({ where: { email } });
  if (!pending) {
    return {
      error: "Заявка не найдена. Заполните форму регистрации заново.",
      emailHint: email,
    };
  }
  if (pending.expiresAt < new Date()) {
    await db.pendingRegistration.delete({ where: { id: pending.id } });
    return {
      error: "Код истёк. Запросите новый.",
      awaitingCode: true,
      emailHint: email,
    };
  }
  // After 5 failed attempts on the same pending row we burn it — the user
  // re-submits the form and gets a fresh code. Stops trivial brute-force.
  if (pending.attempts >= 5) {
    await db.pendingRegistration.delete({ where: { id: pending.id } });
    return {
      error: "Слишком много неверных попыток. Заполните форму заново.",
      emailHint: email,
    };
  }

  if (hashToken(code) !== pending.codeHash) {
    await db.pendingRegistration.update({
      where: { id: pending.id },
      data: { attempts: pending.attempts + 1 },
    });
    return {
      error: "Неверный код. Проверьте письмо и попробуйте ещё раз.",
      awaitingCode: true,
      fieldErrors: { code: "Неверный код" },
      emailHint: email,
    };
  }

  // Promote pending → User. emailVerified set immediately because the user
  // proved control of the address.
  const created = await db.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        email: pending.email,
        name: pending.name,
        passwordHash: pending.passwordHash,
        phone: pending.phone,
        role: "CUSTOMER",
        emailVerified: new Date(),
        notificationsPrefs: pending.consentMarketing
          ? { orderUpdates: true, promotions: true, newsletter: true, sms: false }
          : { orderUpdates: true, promotions: false, newsletter: false, sms: false },
      },
    });
    await tx.pendingRegistration.delete({ where: { id: pending.id } });
    return user;
  });

  // FZ-152 art. 9 cl. 4: log consents with timestamp + IP + UA.
  await logConsent({ userId: created.id, type: "personal_data" });
  if (pending.consentMarketing) {
    await logConsent({ userId: created.id, type: "marketing" });
  }
  await audit({
    type: "signup",
    userId: created.id,
    meta: { consentMarketing: pending.consentMarketing },
  });

  // Welcome email + in-app notification with the welcome promo. Fire-and-
  // forget — the user is already getting auto-signed-in below; failing to
  // send the welcome must not block account creation.
  void sendWelcomeEmail(created.email, created.name ?? "Здравствуйте");
  void createNotification({
    userId: created.id,
    type: "PROMO",
    title: "Промокод WELCOME10 — добро пожаловать!",
    body: "Дарим скидку 10% на первый заказ. Введите WELCOME10 в корзине.",
    link: "/catalog",
  });

  // Admin push: real-time toast on /admin/* via SSE listener. Non-blocking.
  void publish(ADMIN_CHANNEL, {
    type: "user.signup",
    user: {
      id: created.id,
      email: created.email,
      name: created.name ?? null,
    },
  });

  // Auto sign-in. We need the plaintext password — bcrypt is one-way, so we
  // can't recover it from passwordHash. The form submits the email + we know
  // the user proved knowledge of email; but Auth.js needs the password.
  // Workaround: pass a sentinel that auth.ts recognises as "fresh signup".
  // Simpler solution: ask the form to also pass `password` along on confirm.
  // We do that.
  const password = String(formData.get("password") ?? "");
  if (password) {
    try {
      await signIn("credentials", { email, password, redirect: false });
    } catch (e) {
      if (e instanceof AuthError) {
        return {
          ok: true,
          error:
            "Аккаунт создан, но войти автоматически не удалось. Войдите вручную.",
        };
      }
      throw e;
    }
  }
  return { ok: true };
}

export async function resendSignUpCodeAction(
  email: string
): Promise<{ ok: boolean; error?: string }> {
  const ip = await getClientIp();
  const rl = rateLimitWithCleanup(`signup-resend:${ip}:${email}`, 3, 600);
  if (!rl.allowed) {
    return {
      ok: false,
      error: `Подождите ${Math.ceil(rl.resetIn / 60)} мин. перед повторной отправкой.`,
    };
  }
  const pending = await db.pendingRegistration.findUnique({
    where: { email: email.toLowerCase() },
  });
  if (!pending) {
    return { ok: false, error: "Заявка не найдена. Заполните форму заново." };
  }
  const code = randomInt(0, 1_000_000).toString().padStart(6, "0");
  await db.pendingRegistration.update({
    where: { id: pending.id },
    data: {
      codeHash: hashToken(code),
      attempts: 0,
      expiresAt: new Date(Date.now() + 15 * 60 * 1000),
    },
  });
  await sendVerificationCode(pending.email, pending.name, code);
  return { ok: true };
}

const requestResetSchema = z.object({
  email: z.string().email("Введите корректный email"),
});

// Forgot-password: request a reset link. Always returns ok to prevent email
// enumeration via different responses for existing vs non-existing accounts.
export async function requestPasswordResetAction(
  _prev: AuthState,
  formData: FormData
): Promise<AuthState> {
  const ip = await getClientIp();
  const rl = rateLimitWithCleanup(`pwreset:${ip}`, 5, 600);
  if (!rl.allowed) {
    return {
      error: `Слишком много запросов. Попробуйте через ${Math.ceil(rl.resetIn / 60)} мин.`,
    };
  }
  // Turnstile — защита от автоматизированного email-flood по чужим адресам.
  const turnstile = await verifyTurnstileToken(
    String(formData.get("cf-turnstile-response") ?? "") || null,
    ip
  );
  if (!turnstile.ok) {
    return { error: turnstile.reason ?? "Капча не пройдена" };
  }
  const parsed = requestResetSchema.safeParse({
    email: String(formData.get("email") ?? "").toLowerCase(),
  });
  if (!parsed.success) {
    return { error: "Введите корректный email" };
  }
  const user = await db.user.findUnique({
    where: { email: parsed.data.email },
    select: { id: true, name: true, email: true },
  });
  if (user) {
    // Invalidate any prior unused tokens for this user — issuing a new one
    // implies the previous one shouldn't be usable.
    await db.passwordResetRequest.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { usedAt: new Date() },
    });
    const { plain, hash } = generateToken();
    await db.passwordResetRequest.create({
      data: {
        userId: user.id,
        tokenHash: hash,
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      },
    });
    void sendPasswordReset(user.email, user.name ?? "Здравствуйте", plain);
    await audit({ type: "password.reset.requested", userId: user.id });
  }
  return { ok: true };
}

const resetPasswordSchema = z.object({
  token: z.string().min(10),
  password: passwordSchema,
});

export async function resetPasswordAction(
  _prev: AuthState,
  formData: FormData
): Promise<AuthState> {
  const ip = await getClientIp();
  const rl = rateLimitWithCleanup(`pwresetuse:${ip}`, 10, 600);
  if (!rl.allowed) {
    return {
      error: `Слишком много попыток. Попробуйте через ${Math.ceil(rl.resetIn / 60)} мин.`,
    };
  }
  const parsed = resetPasswordSchema.safeParse({
    token: formData.get("token"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return {
      error: "Проверьте поля",
      fieldErrors: Object.fromEntries(
        parsed.error.issues.map((i) => [i.path[0], i.message])
      ),
    };
  }
  const tokenHash = hashToken(parsed.data.token);
  const request = await db.passwordResetRequest.findUnique({
    where: { tokenHash },
    include: { user: true },
  });
  if (!request || request.usedAt || request.expiresAt < new Date()) {
    return { error: "Ссылка недействительна или истекла. Запросите новую." };
  }
  const newHash = await bcrypt.hash(parsed.data.password, 12);
  await db.$transaction([
    db.user.update({
      where: { id: request.userId },
      data: { passwordHash: newHash, passwordChangedAt: new Date() },
    }),
    db.passwordResetRequest.update({
      where: { id: request.id },
      data: { usedAt: new Date() },
    }),
  ]);
  await audit({ type: "password.reset.completed", userId: request.userId });
  return { ok: true };
}

export async function verifyEmailAction(
  rawToken: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!rawToken || rawToken.length < 10) {
    return { ok: false, error: "Ссылка недействительна" };
  }
  const tokenHash = hashToken(rawToken);
  const request = await db.emailVerificationRequest.findUnique({
    where: { tokenHash },
  });
  if (!request || request.expiresAt < new Date()) {
    return { ok: false, error: "Ссылка недействительна или истекла" };
  }
  await db.$transaction([
    db.user.update({
      where: { id: request.userId },
      data: { emailVerified: new Date() },
    }),
    db.emailVerificationRequest.delete({ where: { id: request.id } }),
  ]);
  await audit({ type: "email.verified", userId: request.userId });
  return { ok: true };
}

export async function signOutAction() {
  // Don't redirect from the server — the client wrapper toasts and pushes to "/"
  // so the user gets a clear "вышли из аккаунта" confirmation.
  await audit({ type: "signout" });
  await signOut({ redirect: false });
  return { ok: true } as const;
}
