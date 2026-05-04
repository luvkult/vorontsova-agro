import { CartView } from "./view";

export const metadata = { title: "Корзина" };

export default function CartPage() {
  return (
    <div className="container-page py-8 md:py-12 lg:py-16">
      <h1 className="font-heading text-3xl font-bold tracking-tight md:text-4xl">
        Корзина
      </h1>
      <CartView />
    </div>
  );
}
