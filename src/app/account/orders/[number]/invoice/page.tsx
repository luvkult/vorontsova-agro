import { notFound } from "next/navigation";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { formatPrice } from "@/lib/money";
import { SITE } from "@/lib/site";
import { InvoicePrintTrigger } from "./print-trigger";

export const metadata = {
  title: "Счёт / накладная",
  robots: { index: false, follow: false },
};

type Props = { params: Promise<{ number: string }> };

export default async function InvoicePage({ params }: Props) {
  const session = await auth();
  if (!session?.user?.id) return null;
  const { number } = await params;

  const order = await db.order.findUnique({
    where: { number },
    include: {
      items: true,
      shippingAddress: true,
      user: { select: { name: true, email: true } },
    },
  });
  if (!order || order.userId !== session.user.id) notFound();

  return (
    <div className="mx-auto max-w-3xl bg-white px-6 py-10 print:px-0 print:py-0">
      <div className="flex justify-end print:hidden">
        <InvoicePrintTrigger />
      </div>

      <header className="mt-4 flex flex-wrap items-end justify-between gap-4 border-b border-foreground/15 pb-6">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
            {order.isLegalEntity ? "Счёт на оплату" : "Чек / накладная"}
          </p>
          <h1 className="mt-2 font-heading text-3xl font-bold">
            {order.number}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {formatDateTime(order.createdAt)}
          </p>
        </div>
        <div className="text-right text-sm">
          <p className="font-heading text-base font-bold">{SITE.name}</p>
          <p className="text-muted-foreground">{SITE.legalName}</p>
          <p className="text-muted-foreground">ИНН {SITE.inn}</p>
          <p className="text-muted-foreground">ОГРНИП {SITE.ogrnip}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {SITE.legalAddress}
          </p>
        </div>
      </header>

      <section className="mt-6 grid gap-6 sm:grid-cols-2">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Покупатель
          </h2>
          <p className="mt-2 text-sm font-medium">
            {order.user?.name ?? order.shippingAddress?.fullName ?? "—"}
          </p>
          <p className="text-sm text-muted-foreground">
            {order.user?.email ?? order.guestEmail ?? "—"}
          </p>
        </div>
        {order.shippingAddress && (
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Доставка
            </h2>
            <p className="mt-2 text-sm">
              {order.shippingAddress.cityName}
              {order.shippingAddress.region ? `, ${order.shippingAddress.region}` : ""}
              , {order.shippingAddress.street}
              {order.shippingAddress.house ? `, д. ${order.shippingAddress.house}` : ""}
              {order.shippingAddress.apartment
                ? `, кв. ${order.shippingAddress.apartment}`
                : ""}
            </p>
            <p className="text-sm text-muted-foreground">
              {order.shippingAddress.phone}
            </p>
          </div>
        )}
      </section>

      <section className="mt-8">
        <table className="w-full text-sm">
          <thead className="border-b border-foreground/15 text-xs uppercase tracking-wider text-muted-foreground">
            <tr>
              <th className="py-2 pr-3 text-left font-semibold">Товар</th>
              <th className="py-2 pr-3 text-right font-semibold">Цена</th>
              <th className="py-2 pr-3 text-right font-semibold">Кол-во</th>
              <th className="py-2 text-right font-semibold">Сумма</th>
            </tr>
          </thead>
          <tbody>
            {order.items.map((it) => (
              <tr key={it.id} className="border-b border-foreground/5">
                <td className="py-3 pr-3">
                  <p className="font-medium">{it.productName}</p>
                  <p className="text-xs text-muted-foreground">
                    Артикул: {it.productSku}
                  </p>
                </td>
                <td className="py-3 pr-3 text-right tabular-nums">
                  {formatPrice(it.unitPrice)}
                </td>
                <td className="py-3 pr-3 text-right tabular-nums">
                  {it.quantity}
                </td>
                <td className="py-3 text-right font-semibold tabular-nums">
                  {formatPrice(it.totalPrice)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="mt-6 ml-auto max-w-sm space-y-2 text-sm">
        <div className="flex justify-between">
          <span className="text-muted-foreground">Товары</span>
          <span className="tabular-nums">{formatPrice(order.subtotal)}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-muted-foreground">Доставка</span>
          <span className="tabular-nums">{formatPrice(order.deliveryCost)}</span>
        </div>
        {order.discount > 0 && (
          <div className="flex justify-between">
            <span className="text-muted-foreground">Скидка</span>
            <span className="tabular-nums">−{formatPrice(order.discount)}</span>
          </div>
        )}
        <div className="flex justify-between border-t border-foreground/15 pt-3 font-heading text-lg font-bold">
          <span>К оплате</span>
          <span className="tabular-nums">{formatPrice(order.total)}</span>
        </div>
      </section>

      {/* B2B-блок: реквизиты плательщика и продавца для безналичной оплаты. */}
      {order.isLegalEntity && (
        <section className="mt-10 grid gap-6 rounded-2xl border border-foreground/15 p-5 sm:grid-cols-2">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Плательщик
            </h2>
            <p className="mt-2 text-sm font-medium">{order.legalName}</p>
            <dl className="mt-2 space-y-1 text-xs text-muted-foreground">
              <div>
                <dt className="inline">ИНН: </dt>
                <dd className="inline tabular-nums">{order.legalInn}</dd>
              </div>
              {order.legalKpp && (
                <div>
                  <dt className="inline">КПП: </dt>
                  <dd className="inline tabular-nums">{order.legalKpp}</dd>
                </div>
              )}
              {order.legalAddress && (
                <div>
                  <dt>Юр.адрес:</dt>
                  <dd>{order.legalAddress}</dd>
                </div>
              )}
              {order.legalBankName && (
                <div>
                  <dt>Банк:</dt>
                  <dd>{order.legalBankName}</dd>
                </div>
              )}
              {order.legalBankAccount && (
                <div>
                  <dt className="inline">Р/с: </dt>
                  <dd className="inline tabular-nums">{order.legalBankAccount}</dd>
                </div>
              )}
              {order.legalBankBik && (
                <div>
                  <dt className="inline">БИК: </dt>
                  <dd className="inline tabular-nums">{order.legalBankBik}</dd>
                </div>
              )}
            </dl>
          </div>
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Получатель платежа
            </h2>
            <p className="mt-2 text-sm font-medium">{SITE.legalName}</p>
            <dl className="mt-2 space-y-1 text-xs text-muted-foreground">
              <div>
                <dt className="inline">ИНН: </dt>
                <dd className="inline tabular-nums">{SITE.inn}</dd>
              </div>
              <div>
                <dt className="inline">ОГРНИП: </dt>
                <dd className="inline tabular-nums">{SITE.ogrnip}</dd>
              </div>
              <div>
                <dt>Банк:</dt>
                <dd>{SITE.bank.name}</dd>
              </div>
              <div>
                <dt className="inline">БИК: </dt>
                <dd className="inline tabular-nums">{SITE.bank.bik}</dd>
              </div>
              <div>
                <dt className="inline">К/с: </dt>
                <dd className="inline tabular-nums">{SITE.bank.corrAccount}</dd>
              </div>
              <div>
                <dt className="inline">Р/с: </dt>
                <dd className="inline tabular-nums">{SITE.bank.settlementAccount}</dd>
              </div>
            </dl>
          </div>
          <div className="sm:col-span-2 rounded-xl bg-secondary/30 p-3 text-xs">
            <strong className="font-medium">Назначение платежа:</strong> Оплата по счёту № {order.number} от{" "}
            {formatDateTime(order.createdAt)}. Без НДС.
          </div>
        </section>
      )}

      {/* COD-плашка: предупреждение о наложенном платеже. */}
      {order.codAmount && order.codAmount > 0 && (
        <section className="mt-6 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          <strong className="font-medium">Наложенный платёж — {formatPrice(order.codAmount)}.</strong>{" "}
          Сумма передаётся в СДЭК; вы оплачиваете её при получении посылки в ПВЗ.
        </section>
      )}

      <footer className="mt-10 border-t border-foreground/15 pt-6 text-xs text-muted-foreground">
        <p>
          Чек носит информационный характер и формируется автоматически. Для
          юридически значимого документа обратитесь к менеджеру:{" "}
          {SITE.phone} · {SITE.email}.
        </p>
        <p className="mt-2">
          54-ФЗ — фискальный чек об оплате формирует и направляет ЮKassa на email
          покупателя в момент проведения платежа.
        </p>
      </footer>
    </div>
  );
}
