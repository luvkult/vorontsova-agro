import { redirect } from "next/navigation";
import Link from "next/link";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { CheckoutForm } from "./form";

export const metadata = { title: "Оформление заказа" };

export default async function CheckoutPage() {
  const session = await auth();
  // Guests are bounced back to /cart where the CTA opens the auth modal.
  // Direct deep-links to /checkout are rare; we'd rather keep the user
  // in the shopping flow than dump them on a standalone /sign-in page.
  if (!session?.user?.id) redirect("/cart");
  // Staff and admins place orders through the cashier flow, not the
  // public checkout. Self-orders by admins distort sales analytics.
  if (session.user.role === "ADMIN" || session.user.role === "STAFF") {
    redirect("/");
  }

  const [profile, savedAddresses] = await Promise.all([
    db.user.findUnique({
      where: { id: session.user.id },
      select: { name: true, email: true, phone: true },
    }),
    // Surface every saved address so the user can pick one with a single
    // tap on /checkout. `isDefault` ordering matches /account/addresses
    // pre-selection logic.
    db.address.findMany({
      where: { userId: session.user.id },
      orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
      select: {
        id: true,
        cityId: true,
        cityName: true,
        region: true,
        street: true,
        house: true,
        apartment: true,
        postalCode: true,
        isDefault: true,
      },
      take: 6,
    }),
  ]);

  return (
    <div className="container-page py-8 md:py-12 lg:py-16">
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink href="/">Главная</BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbLink href="/cart">Корзина</BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>Оформление</BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <h1 className="mt-4 font-heading text-3xl font-bold tracking-tight md:text-4xl">
        Оформление заказа
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Заказчик:{" "}
        <span className="font-medium text-foreground">
          {session.user.name ?? session.user.email}
        </span>
      </p>

      <CheckoutForm
        defaultName={profile?.name ?? session.user.name ?? ""}
        defaultEmail={profile?.email ?? session.user.email ?? ""}
        defaultPhone={profile?.phone ?? ""}
        savedAddresses={savedAddresses}
      />

      <p className="mt-6 text-xs text-muted-foreground">
        Оформляя заказ, вы соглашаетесь с{" "}
        <Link href="/offer" className="underline">
          публичной офертой
        </Link>{" "}
        и{" "}
        <Link href="/privacy" className="underline">
          политикой обработки персональных данных
        </Link>{" "}
        (ФЗ-152).
      </p>
    </div>
  );
}
