import Link from "next/link";
import { Mail, MapPin, Phone, Clock } from "lucide-react";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { YandexPickupMapLoader } from "@/components/map/yandex-pickup-map-loader";
import { Reveal, RevealItem, RevealStagger } from "@/components/motion/reveal";
import { db } from "@/lib/db";
import { SITE } from "@/lib/site";

export const metadata = {
  title: "Контакты",
  description: "Адреса и пункты самовывоза Воронцова Агро по Дальнему Востоку.",
};

export const revalidate = 3600;

export default async function ContactsPage() {
  const points = await db.pickupPoint.findMany({
    where: { isActive: true },
    include: { city: true },
    orderBy: { id: "asc" },
  });

  return (
    <div className="container-page py-8 md:py-12 lg:py-16">
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink href="/">Главная</BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>Контакты</BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
      <Reveal>
        <h1 className="mt-4 font-heading text-3xl font-bold tracking-tight md:text-5xl">
          Контакты
        </h1>
      </Reveal>

      <Reveal className="mt-6">
        <YandexPickupMapLoader
          points={points
            .filter((p) => p.latitude && p.longitude)
            .map((p) => ({
              id: p.id,
              cityName: p.city.name,
              region: p.city.region,
              address: p.address,
              schedule: p.schedule,
              phone: p.phone,
              latitude: p.latitude!,
              longitude: p.longitude!,
            }))}
        />
      </Reveal>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_360px]">
        <section>
          <Reveal>
            <h2 className="font-heading text-xl font-semibold">
              Пункты самовывоза
            </h2>
          </Reveal>
          <RevealStagger className="mt-4 grid gap-3 md:grid-cols-2">
            {points.map((p) => (
              <RevealItem
                key={p.id}
                className="rounded-2xl border border-border bg-card p-5"
              >
                <div className="flex items-start gap-3">
                  <MapPin className="mt-0.5 size-5 shrink-0 text-brand" />
                  <div>
                    <p className="font-semibold">
                      {p.city.name}
                      {p.city.region && (
                        <span className="text-muted-foreground">
                          {" "}
                          · {p.city.region}
                        </span>
                      )}
                    </p>
                    <p className="mt-1 text-sm">{p.address}</p>
                    {p.schedule && (
                      <p className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Clock className="size-3" />
                        {p.schedule}
                      </p>
                    )}
                    {p.phone && (
                      <a
                        href={`tel:${p.phone.replace(/\D/g, "")}`}
                        className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground hover:text-brand"
                      >
                        <Phone className="size-3" />
                        {p.phone}
                      </a>
                    )}
                  </div>
                </div>
              </RevealItem>
            ))}
          </RevealStagger>
        </section>

        <Reveal as="div">
        <aside className="flex flex-col gap-6 rounded-3xl border border-border bg-card p-6">
          <div>
            <h3 className="font-heading text-lg font-semibold">Главный офис</h3>
            <p className="mt-2 text-sm text-muted-foreground">{SITE.address}</p>
          </div>
          <div>
            <h3 className="font-heading text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              Телефон
            </h3>
            <a
              href={`tel:${SITE.phone.replace(/\D/g, "")}`}
              className="mt-2 flex items-center gap-2 font-medium hover:text-brand"
            >
              <Phone className="size-4" />
              {SITE.phone}
            </a>
          </div>
          <div>
            <h3 className="font-heading text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              Email
            </h3>
            <a
              href={`mailto:${SITE.email}`}
              className="mt-2 flex items-center gap-2 font-medium hover:text-brand"
            >
              <Mail className="size-4" />
              {SITE.email}
            </a>
          </div>
          <div className="rounded-xl bg-secondary/60 p-4 text-xs text-muted-foreground">
            <p className="font-semibold text-foreground">Реквизиты</p>
            <p className="mt-1.5">{SITE.legalName}</p>
            <p>ИНН {SITE.inn}</p>
            <p>ОГРНИП {SITE.ogrnip}</p>
            <p className="mt-1">Юр. адрес: {SITE.legalAddress}</p>
          </div>
          <Link
            href="/privacy"
            className="mt-auto block text-xs text-muted-foreground underline-offset-4 hover:underline"
          >
            Политика конфиденциальности
          </Link>
        </aside>
        </Reveal>
      </div>
    </div>
  );
}
