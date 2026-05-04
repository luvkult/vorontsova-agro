import "server-only";

// Cloudflare Turnstile server-side verification. The widget on the client
// produces a `cf-turnstile-response` token; we POST it to Cloudflare's siteverify
// endpoint with our secret. If the secret is unset (dev without keys) we
// fail open so local development isn't blocked.
//
// Docs: https://developers.cloudflare.com/turnstile/get-started/server-side-validation/

const ENDPOINT = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export const TURNSTILE_SITE_KEY =
  process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";

const SECRET = process.env.TURNSTILE_SECRET_KEY ?? "";

export const isTurnstileConfigured = Boolean(TURNSTILE_SITE_KEY && SECRET);

export async function verifyTurnstileToken(
  token: string | null | undefined,
  remoteIp?: string | null
): Promise<{ ok: boolean; reason?: string }> {
  if (!isTurnstileConfigured) {
    // Dev / build without keys — skip the check rather than blocking auth.
    return { ok: true };
  }
  if (!token) {
    return { ok: false, reason: "Подтвердите, что вы не робот" };
  }

  const form = new URLSearchParams();
  form.set("secret", SECRET);
  form.set("response", token);
  if (remoteIp) form.set("remoteip", remoteIp);

  let result: { success: boolean; "error-codes"?: string[] };
  try {
    const r = await fetch(ENDPOINT, {
      method: "POST",
      body: form,
      // Turnstile siteverify is fast (<200ms p95), but cap to keep auth path
      // responsive even if Cloudflare has a hiccup.
      signal: AbortSignal.timeout(5000),
    });
    result = (await r.json()) as typeof result;
  } catch {
    return { ok: false, reason: "Не удалось проверить капчу. Попробуйте ещё раз." };
  }
  if (!result.success) {
    return {
      ok: false,
      reason: "Капча не пройдена. Обновите страницу и попробуйте ещё раз.",
    };
  }
  return { ok: true };
}
