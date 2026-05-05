/**
 * One-shot post-deploy hardening for production:
 *  1. Rotates the admin password to a freshly generated strong secret.
 *  2. Deactivates every non-admin user (demo customer, seed-time accounts).
 *
 * Run inside the migrate / tools container after `prisma db push` has
 * applied the `User.isActive` column:
 *
 *   docker compose -f docker-compose.prod.yml --profile tools run --rm \
 *     migrate npx tsx scripts/post-deploy-prod.ts
 *
 * The new admin password is printed once to stdout. Capture it from the
 * container logs and store it in the password manager — the script does
 * not persist it anywhere else.
 */

import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";

const ADMIN_EMAIL = "admin@vorontsova-agro.ru";

function generatePassword(): string {
  return randomBytes(18)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

async function main() {
  const admin = await db.user.findUnique({ where: { email: ADMIN_EMAIL } });
  if (!admin) {
    throw new Error(`admin not found: ${ADMIN_EMAIL}`);
  }

  const newPassword = generatePassword();
  const passwordHash = await bcrypt.hash(newPassword, 12);

  await db.user.update({
    where: { id: admin.id },
    data: {
      passwordHash,
      passwordChangedAt: new Date(),
      failedSignInCount: 0,
      lockedUntil: null,
      isActive: true,
    },
  });

  const deactivated = await db.user.updateMany({
    where: { email: { not: ADMIN_EMAIL } },
    data: { isActive: false },
  });

  console.log("=".repeat(60));
  console.log("POST-DEPLOY HARDENING DONE");
  console.log("=".repeat(60));
  console.log(`Admin email:      ${ADMIN_EMAIL}`);
  console.log(`Admin password:   ${newPassword}`);
  console.log(`Other users deactivated: ${deactivated.count}`);
  console.log("=".repeat(60));
  console.log("Save the password now. It is not stored anywhere else.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
