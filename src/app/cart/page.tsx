import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { CartView } from "./view";

export const metadata = { title: "Корзина" };

export default async function CartPage() {
  // Hide the shopping flow from staff entirely — same intent as the
  // hidden cart icon in the header. They land on the homepage if they
  // navigate here directly.
  const session = await auth();
  if (session?.user?.role === "ADMIN" || session?.user?.role === "STAFF") {
    redirect("/");
  }
  return (
    <div className="container-page py-8 md:py-12 lg:py-16">
      <h1 className="font-heading text-3xl font-bold tracking-tight md:text-4xl">
        Корзина
      </h1>
      <CartView />
    </div>
  );
}
