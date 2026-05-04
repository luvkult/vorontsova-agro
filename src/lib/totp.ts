import { TOTP, Secret } from "otpauth";
import QRCode from "qrcode";
import { SITE } from "./site";

// TOTP for 2FA — RFC 6238 compatible with Google Authenticator, Authy, 1Password.

export function generateSecret(): string {
  return new Secret({ size: 20 }).base32;
}

function totpFor(secret: string, accountName: string): TOTP {
  return new TOTP({
    issuer: SITE.name,
    label: accountName,
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret: Secret.fromBase32(secret),
  });
}

export function buildOtpauthUri(secret: string, accountName: string): string {
  return totpFor(secret, accountName).toString();
}

export async function buildQrDataUrl(secret: string, accountName: string): Promise<string> {
  const uri = buildOtpauthUri(secret, accountName);
  return QRCode.toDataURL(uri, { margin: 1, width: 240 });
}

export type TotpVerifyResult =
  | { ok: false }
  | { ok: true; counter: number };

export function verifyToken(
  secret: string,
  token: string,
  accountName: string
): TotpVerifyResult {
  // Allow ±1 step (30s window) drift between server and device clocks.
  const delta = totpFor(secret, accountName).validate({
    token: token.replace(/\s/g, ""),
    window: 1,
  });
  if (delta === null) return { ok: false };
  const counter = Math.floor(Date.now() / 1000 / 30) + delta;
  return { ok: true, counter };
}
