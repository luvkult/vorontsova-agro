import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { PrismaAdapter } from "@auth/prisma-adapter";
import bcrypt from "bcryptjs";
import { z } from "zod";

import { db } from "@/lib/db";
import { verifyToken } from "@/lib/totp";
import { decryptSecret } from "@/lib/secret-cipher";
import { consumeRecoveryCode, parseRecoveryCodes } from "@/lib/recovery-codes";
import authConfig from "./auth.config";
import type { UserRole } from "@/generated/prisma/enums";

// Sign-in path validates only that fields are present — the password
// requirements (length, complexity) are enforced at sign-up. Hashes from
// legacy accounts may be shorter than current policy; refuse to authenticate
// non-empty strings is the worst-case outcome (correct).
const credentialsSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  totpToken: z.string().optional(),
  // Single-use recovery code accepted in place of a TOTP token when the
  // user has lost access to their authenticator app.
  recoveryCode: z.string().optional(),
});

export const { handlers, auth, signIn, signOut } = NextAuth({
  // Cast: custom Prisma output is structurally compatible with adapter's expected client.
  adapter: PrismaAdapter(db as unknown as Parameters<typeof PrismaAdapter>[0]),
  session: {
    strategy: "jwt",
    maxAge: 7 * 24 * 60 * 60,
    updateAge: 60 * 60,
  },
  trustHost: true,
  // TOTP_REQUIRED / TOTP_INVALID / RECOVERY_INVALID are control-flow signals
  // we throw from authorize() to drive the form between credential and 2FA
  // steps. Auth.js wraps them in CallbackRouteError and logs as errors —
  // suppress that noise; real errors still surface.
  logger: {
    error(err) {
      const cause = (err as { cause?: { err?: { message?: string } } }).cause?.err
        ?.message;
      if (
        cause === "TOTP_REQUIRED" ||
        cause === "TOTP_INVALID" ||
        cause === "RECOVERY_INVALID" ||
        cause === "ACCOUNT_LOCKED"
      ) {
        return;
      }
      console.error(err);
    },
  },
  ...authConfig,
  providers: [
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Пароль", type: "password" },
        totpToken: { label: "Код 2FA", type: "text" },
        recoveryCode: { label: "Резервный код", type: "text" },
      },
      async authorize(rawCredentials) {
        const parsed = credentialsSchema.safeParse(rawCredentials);
        if (!parsed.success) return null;

        const { email, password, totpToken, recoveryCode } = parsed.data;
        const user = await db.user.findUnique({
          where: { email },
          select: {
            id: true,
            email: true,
            name: true,
            image: true,
            role: true,
            passwordHash: true,
            totpEnabled: true,
            totpSecret: true,
            recoveryCodes: true,
            failedSignInCount: true,
            lockedUntil: true,
            isActive: true,
          },
        });
        // Always run a bcrypt compare even when the user doesn't exist, so the
        // response time doesn't reveal which emails are registered (timing
        // user-enumeration). The dummy hash is a fixed pre-computed bcrypt of
        // a random string.
        const DUMMY_HASH =
          "$2a$12$CwTycUXWue0Thq9StjUM0uJ8h6qB2g9.TPp5Yk0Y6sK3yqvXYxN9C";
        if (!user || !user.passwordHash) {
          await bcrypt.compare(password, DUMMY_HASH);
          return null;
        }

        // Permanently deactivated by an admin — refuse before lockout
        // checks so a stale rate-limit message can't hint at the status.
        if (!user.isActive) {
          throw new Error("ACCOUNT_DEACTIVATED");
        }

        // Lockout: after 10 failed attempts, deny sign-in for 15 minutes.
        // Distinct from per-IP rate-limit — protects against credential
        // stuffing from a botnet of unique IPs against a single account.
        if (user.lockedUntil && user.lockedUntil > new Date()) {
          throw new Error("ACCOUNT_LOCKED");
        }

        const passwordOk = await bcrypt.compare(password, user.passwordHash);
        if (!passwordOk) {
          const next = user.failedSignInCount + 1;
          await db.user.update({
            where: { id: user.id },
            data: {
              failedSignInCount: next,
              lockedUntil:
                next >= 10
                  ? new Date(Date.now() + 15 * 60 * 1000)
                  : user.lockedUntil,
            },
          });
          return null;
        }
        // Successful password — reset counter (TOTP step still pending below).
        if (user.failedSignInCount > 0 || user.lockedUntil) {
          await db.user.update({
            where: { id: user.id },
            data: { failedSignInCount: 0, lockedUntil: null },
          });
        }

        // 2FA challenge — if enabled, require valid TOTP token OR a
        // single-use recovery code as fallback when the device is lost.
        if (user.totpEnabled && user.totpSecret) {
          if (recoveryCode) {
            const records = parseRecoveryCodes(user.recoveryCodes);
            const r = consumeRecoveryCode(records, recoveryCode);
            if (!r.ok) throw new Error("RECOVERY_INVALID");
            await db.user.update({
              where: { id: user.id },
              data: { recoveryCodes: r.updated },
            });
            return {
              id: user.id,
              email: user.email,
              name: user.name ?? undefined,
              image: user.image ?? undefined,
              role: user.role,
            };
          }
          if (!totpToken) {
            throw new Error("TOTP_REQUIRED");
          }
          const fullUser = await db.user.findUnique({
            where: { id: user.id },
            select: { totpLastUsedCounter: true },
          });
          const decryptedSecret = decryptSecret(user.totpSecret);
          const result = verifyToken(decryptedSecret, totpToken, user.email);
          if (process.env.NODE_ENV !== "production") {
            console.log("[totp] verify", {
              email: user.email,
              ok: result.ok,
              counter: result.ok ? result.counter : null,
              lastUsed: fullUser?.totpLastUsedCounter ?? null,
            });
          }
          if (!result.ok) throw new Error("TOTP_INVALID");
          // Replay protection: each step (30s) can be used at most once.
          // Skip strict check in dev to make troubleshooting easier — a
          // counter that somehow ran ahead of current device step would
          // otherwise lock the user out of every login attempt.
          if (
            process.env.NODE_ENV === "production" &&
            fullUser?.totpLastUsedCounter !== null &&
            fullUser?.totpLastUsedCounter !== undefined &&
            result.counter <= fullUser.totpLastUsedCounter
          ) {
            throw new Error("TOTP_INVALID");
          }
          await db.user.update({
            where: { id: user.id },
            data: { totpLastUsedCounter: result.counter },
          });
        }

        return {
          id: user.id,
          email: user.email,
          name: user.name ?? undefined,
          image: user.image ?? undefined,
          role: user.role,
        };
      },
    }),
  ],
  callbacks: {
    ...authConfig.callbacks,
    async jwt({ token, user, trigger }) {
      // Run the edge-safe persistence (role, id) first so subsequent logic
      // sees a fully populated token in either runtime.
      const base = await authConfig.callbacks!.jwt!({ token, user, account: null });
      const t = (base ?? token) as typeof token;
      if (user) {
        delete (t as { deleted?: boolean }).deleted;
      }
      // Heavy re-validation only runs on session refresh and only here
      // (Prisma is not edge-compatible). Sign-in already has fresh data
      // straight from authorize().
      if (trigger === "update" && t.sub) {
        const fresh = await db.user.findUnique({
          where: { id: t.sub },
          select: {
            id: true,
            role: true,
            email: true,
            passwordChangedAt: true,
          },
        });
        if (!fresh) {
          (t as { deleted?: boolean }).deleted = true;
        } else {
          (t as { role?: UserRole }).role = fresh.role;
          t.email = fresh.email;
          const iat = (t as { iat?: number }).iat;
          if (
            fresh.passwordChangedAt &&
            iat &&
            fresh.passwordChangedAt.getTime() / 1000 > iat
          ) {
            (t as { deleted?: boolean }).deleted = true;
          }
        }
      }
      return t;
    },
    async session({ session, token }) {
      if ((token as { deleted?: boolean }).deleted) {
        return { ...session, user: undefined as never };
      }
      // Delegate the role/id mapping to the edge config so both runtimes
      // produce identical session shapes.
      return authConfig.callbacks!.session!({ session, token, user: undefined as never, newSession: undefined, trigger: "update" });
    },
  },
});
