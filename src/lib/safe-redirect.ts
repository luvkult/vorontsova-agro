// Whitelist user-controlled redirect targets to local relative paths only,
// so a crafted `next=https://evil.com` query parameter cannot send users
// outside the site after login. Returns the path if safe, fallback otherwise.
export function safeNextPath(
  raw: string | null | undefined,
  fallback = "/account"
): string {
  if (!raw) return fallback;
  // Must start with a single "/" — block "//host" (protocol-relative) and
  // any absolute URL ("http://", "https://", "javascript:", etc.).
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) {
    return fallback;
  }
  return raw;
}
