import { auth } from "@/auth";
import { db } from "@/lib/db";
import { Badge } from "@/components/ui/badge";
import { AddressFormDialog } from "./address-form-dialog";
import { AddressActionsRow } from "./address-actions-row";

export const metadata = { title: "Адреса доставки" };

export default async function AddressesPage() {
  const session = await auth();
  if (!session?.user?.id) return null;

  const addresses = await db.address.findMany({
    where: { userId: session.user.id },
    orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
  });

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="font-heading text-xl font-semibold">Адреса доставки</h2>
        <AddressFormDialog mode="create" />
      </div>

      {addresses.length === 0 ? (
        <div className="mt-5 rounded-3xl border border-dashed border-border bg-card/40 p-10 text-center text-muted-foreground">
          Адресов пока нет. Добавьте первый — он автоматически станет основным.
        </div>
      ) : (
        <div className="mt-5 grid gap-3 md:grid-cols-2">
          {addresses.map((a) => (
            <article
              key={a.id}
              className="rounded-2xl border border-border bg-card p-5 text-sm"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="font-semibold">{a.fullName}</p>
                {a.isDefault && (
                  <Badge className="rounded-full border-0 bg-success/15 text-success">
                    Основной
                  </Badge>
                )}
              </div>
              <p className="mt-1 text-muted-foreground">
                {a.cityName}
                {a.region ? `, ${a.region}` : ""}, {a.street}
                {a.house ? `, д. ${a.house}` : ""}
                {a.apartment ? `, кв. ${a.apartment}` : ""}
                {a.postalCode ? ` · ${a.postalCode}` : ""}
              </p>
              <p className="mt-1 text-muted-foreground">{a.phone}</p>
              {a.comment && (
                <p className="mt-2 rounded-md bg-secondary/60 px-3 py-2 text-xs text-muted-foreground">
                  {a.comment}
                </p>
              )}
              <AddressActionsRow address={a} />
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
