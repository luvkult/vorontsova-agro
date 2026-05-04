import Link from "next/link";
import { SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Страница не найдена" };

export default function NotFound() {
  return (
    <div className="container-page py-16 md:py-24">
      <div className="mx-auto max-w-md text-center">
        <div className="mx-auto grid size-16 place-items-center rounded-full bg-secondary text-muted-foreground">
          <SearchX className="size-8" />
        </div>
        <p className="mt-6 font-heading text-5xl font-bold tracking-tight">
          404
        </p>
        <h1 className="mt-2 font-heading text-2xl font-bold tracking-tight">
          Страница не найдена
        </h1>
        <p className="mt-3 text-sm text-muted-foreground">
          Возможно, страница была удалена или адрес введён неправильно.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-2">
          <Button
            asChild
            className="rounded-full bg-foreground text-background hover:bg-foreground/85"
          >
            <Link href="/">На главную</Link>
          </Button>
          <Button asChild variant="outline" className="rounded-full">
            <Link href="/catalog">В каталог</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
