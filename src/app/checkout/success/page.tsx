import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/db";
import { formatPrice } from "@/lib/money";
import { CartCleanup } from "./cart-cleanup";

type Props = {
  searchParams: Promise<{ orderId?: string }>;
};

export const metadata = { title: "Заказ оформлен" };

export default async function SuccessPage({ searchParams }: Props) {
  const { orderId } = await searchParams;
  const order = orderId
    ? await db.order.findUnique({
        where: { id: orderId },
        include: { items: true },
      })
    : null;

  return (
    <div className="container-page py-16">
      <CartCleanup />
      <div className="mx-auto max-w-xl rounded-3xl border border-border bg-card p-8 text-center md:p-12">
        <CheckCircle2 className="mx-auto size-14 text-success" />
        <h1 className="mt-5 font-heading text-3xl font-bold tracking-tight">
          Заказ оформлен!
        </h1>
        {order ? (
          <>
            <p className="mt-3 text-muted-foreground">
              Номер заказа:{" "}
              <span className="font-mono font-semibold text-foreground">
                {order.number}
              </span>
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              Сумма к оплате:{" "}
              <span className="font-semibold text-foreground">
                {formatPrice(order.total)}
              </span>
            </p>
            <p className="mt-4 text-sm text-muted-foreground">
              Менеджер свяжется с вами в течение часа в рабочее время. Статус
              заказа отслеживайте в личном кабинете.
            </p>
          </>
        ) : (
          <p className="mt-3 text-muted-foreground">
            Заказ создан и принят к обработке.
          </p>
        )}
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Button
            asChild
            className="h-11 rounded-full bg-foreground px-6 text-background hover:bg-foreground/90"
          >
            <Link href={order ? `/account/orders/${order.number}` : "/account/orders"}>
              Перейти к заказу
            </Link>
          </Button>
          <Button asChild variant="outline" className="h-11 rounded-full">
            <Link href="/catalog">К каталогу</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
