import "server-only";
import { randomBytes, createHash } from "node:crypto";

// Generate a 256-bit URL-safe token. The plain value is shown to the user
// once (in the email link); only its SHA-256 hash is stored in the database
// so a leaked DB dump does not reveal usable reset/verify links.
export function generateToken(): { plain: string; hash: string } {
  const plain = randomBytes(32).toString("base64url");
  const hash = hashToken(plain);
  return { plain, hash };
}

export function hashToken(plain: string): string {
  return createHash("sha256").update(plain).digest("hex");
}
