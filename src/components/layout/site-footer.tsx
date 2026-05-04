import Link from "next/link";
import { Mail, MapPin, Phone } from "lucide-react";
import { CookieSettingsLink } from "@/components/cookie-settings-link";
import { BrandLogo } from "@/components/brand/brand-logo";
import { NAV, SITE } from "@/lib/site";

export function SiteFooter() {
  return (
    <footer className="border-t border-border bg-brand bg-brand-aurora text-brand-foreground print:hidden">
      <div className="container-page grid grid-cols-12 gap-x-4 gap-y-8 py-10 md:gap-10 md:py-14">
        {/* Brand — full width on mobile, 4 cols on md+ */}
        <div className="col-span-12 md:col-span-4">
          <BrandLogo size={44} variant="light" textTone="inverted" />
          <p className="mt-4 max-w-sm text-sm leading-relaxed opacity-80 md:mt-5">
            Интернет-магазин садового и сельхозинструмента ИП Воронцова М.С.
            Поставки по Дальнему Востоку с 2022 года.
          </p>
          <div className="mt-4 space-y-2 text-sm md:mt-6 md:space-y-3">
            <a
              href={`tel:${SITE.phone.replace(/\D/g, "")}`}
              className="flex items-center gap-2.5 hover:text-ochre"
            >
              <Phone className="size-4" />
              {SITE.phone}
            </a>
            <a
              href={`mailto:${SITE.email}`}
              className="flex items-center gap-2.5 hover:text-ochre"
            >
              <Mail className="size-4" />
              {SITE.email}
            </a>
            <div className="flex items-start gap-2.5">
              <MapPin className="mt-0.5 size-4" />
              <span>{SITE.address}</span>
            </div>
          </div>
        </div>

        {/* Магазин — half on mobile, narrow on desktop */}
        <div className="col-span-6 md:col-span-2">
          <h4 className="font-heading text-xs font-semibold uppercase tracking-wider opacity-70 md:text-sm">
            Магазин
          </h4>
          <ul className="mt-3 space-y-2 text-sm md:mt-4 md:space-y-2.5">
            <li>
              <Link href="/catalog" className="opacity-80 hover:opacity-100 hover:text-ochre">
                Каталог товаров
              </Link>
            </li>
            <li>
              <Link href="/brands" className="opacity-80 hover:opacity-100 hover:text-ochre">
                Бренды
              </Link>
            </li>
            <li>
              <Link href="/sale" className="opacity-80 hover:opacity-100 hover:text-ochre">
                Скидки
              </Link>
            </li>
            <li>
              <Link href="/new" className="opacity-80 hover:opacity-100 hover:text-ochre">
                Новинки
              </Link>
            </li>
          </ul>
        </div>

        {/* Помощь — half on mobile, narrow on desktop */}
        <div className="col-span-6 md:col-span-2">
          <h4 className="font-heading text-xs font-semibold uppercase tracking-wider opacity-70 md:text-sm">
            Помощь
          </h4>
          <ul className="mt-3 space-y-2 text-sm md:mt-4 md:space-y-2.5">
            <li>
              <Link href="/delivery" className="opacity-80 hover:opacity-100 hover:text-ochre">
                Доставка и оплата
              </Link>
            </li>
            <li>
              <Link href="/warranty" className="opacity-80 hover:opacity-100 hover:text-ochre">
                Гарантия и возврат
              </Link>
            </li>
            <li>
              <Link href="/contacts" className="opacity-80 hover:opacity-100 hover:text-ochre">
                Контакты
              </Link>
            </li>
            <li>
              <Link href="/faq" className="opacity-80 hover:opacity-100 hover:text-ochre">
                Частые вопросы
              </Link>
            </li>
          </ul>
        </div>

        {/* Реквизиты — full row on mobile, 4 cols on desktop */}
        <div className="col-span-12 md:col-span-4">
          <h4 className="font-heading text-xs font-semibold uppercase tracking-wider opacity-70 md:text-sm">
            Реквизиты
          </h4>
          <dl className="mt-3 grid grid-cols-[max-content_1fr] gap-x-3 gap-y-1.5 text-xs leading-snug md:mt-4 md:grid-cols-2 md:gap-x-4 md:gap-y-2 md:text-sm">
            <dt className="opacity-60">ИП</dt>
            <dd>Воронцова Мария Сергеевна</dd>
            <dt className="opacity-60">ИНН</dt>
            <dd className="font-mono md:font-sans">{SITE.inn}</dd>
            <dt className="opacity-60">ОГРНИП</dt>
            <dd className="font-mono md:font-sans">{SITE.ogrnip}</dd>
            <dt className="opacity-60">Режим</dt>
            <dd>УСН</dd>
            <dt className="opacity-60">График</dt>
            <dd>{SITE.workingHours}</dd>
          </dl>
          <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs opacity-80 md:mt-5">
            {NAV.legal.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className="hover:text-ochre">
                  {item.label}
                </Link>
              </li>
            ))}
            <li>
              <CookieSettingsLink className="hover:text-ochre" />
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-brand-foreground/10">
        <div className="container-page flex flex-col items-start justify-between gap-3 py-5 text-xs opacity-70 md:flex-row md:items-center">
          <p className="flex items-center gap-3">
            <span>
              © {new Date().getFullYear()} {SITE.legalName}. Все права защищены.
            </span>
            <span className="rounded border border-brand-foreground/30 px-1.5 py-0.5 text-[10px] font-semibold leading-none">
              6+
            </span>
          </p>
          <p>
            Цены на сайте носят информационный характер и не являются публичной
            офертой (ст. 437 ГК РФ). Подтверждение цены — менеджер при оформлении
            заказа.
          </p>
        </div>
      </div>
    </footer>
  );
}
