import { auth } from "@/auth";
import { db } from "@/lib/db";
import { TotpSetup } from "./totp-setup";

export const metadata = { title: "Безопасность" };

export default async function SecurityPage() {
  const session = await auth();
  if (!session?.user?.id) return null;

  const user = await db.user.findUnique({
    where: { id: session.user.id },
    select: { email: true, totpEnabled: true },
  });
  if (!user) return null;

  return (
    <section className="space-y-5">
      <div>
        <h2 className="font-heading text-xl font-semibold">Безопасность</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Защитите аккаунт двухфакторной аутентификацией. Особенно рекомендуется
          для администраторов и сотрудников.
        </p>
      </div>
      <TotpSetup enabled={user.totpEnabled} accountEmail={user.email} />
    </section>
  );
}
