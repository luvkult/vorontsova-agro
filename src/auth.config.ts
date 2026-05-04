import type { NextAuthConfig } from "next-auth";

// Edge-safe Auth.js config used by proxy.ts. Heavy providers
// (Credentials with bcrypt + Prisma) live in full auth.ts, which is not edge-compatible.
//
// CRITICAL: session and jwt callbacks MUST live here, not in auth.ts. The
// edge middleware loads only this config — without these callbacks the
// JWT custom claims (`role`, `id`) never reach `auth.user` in
// `authorized()`, and every admin / staff request gets redirected to
// /sign-in even with a valid session, producing an infinite redirect loop.
export default {
  pages: {
    signIn: "/sign-in",
    error: "/sign-in",
  },
  providers: [],
  callbacks: {
    async jwt({ token, user }) {
      // Persist `role` + `id` into the JWT on initial sign-in. Subsequent
      // requests just decode the token. Heavy DB-backed re-validation
      // (passwordChangedAt, deleted user) lives in auth.ts where Prisma
      // is available.
      if (user) {
        const u = user as { role?: string; id?: string };
        if (u.role) (token as { role?: string }).role = u.role;
        if (u.id) (token as { id?: string }).id = u.id;
      }
      return token;
    },
    async session({ session, token }) {
      // Surface the JWT claims into session.user so layout / page guards and
      // this file's `authorized()` callback see the same user shape on both
      // edge and server runtimes.
      if (session.user && token.sub) {
        session.user.id = token.sub;
      }
      const role = (token as { role?: string }).role;
      if (session.user && role) {
        (session.user as { role?: string }).role = role;
      }
      return session;
    },
    authorized({ auth, request }) {
      const { pathname } = request.nextUrl;
      const isLoggedIn = !!auth?.user;
      const role = (auth?.user as { role?: string } | undefined)?.role;

      if (pathname.startsWith("/admin")) {
        return isLoggedIn && (role === "ADMIN" || role === "STAFF");
      }
      if (pathname.startsWith("/account") || pathname.startsWith("/checkout")) {
        return isLoggedIn;
      }
      return true;
    },
  },
} satisfies NextAuthConfig;
