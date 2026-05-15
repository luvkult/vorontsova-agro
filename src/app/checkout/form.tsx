"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Banknote,
  CreditCard,
  MapPin,
  Package,
  Tag,
  Truck,
  Wallet,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PhoneInput } from "@/components/ui/phone-input";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { AddressSuggest, type ParsedAddress } from "@/components/dadata/address-suggest";
import { useCart, selectSubtotal, selectDiscount } from "@/lib/cart-store";
import { formatPrice } from "@/lib/money";
import { useCity, reDetectCity } from "@/lib/city-store";
import { useCitySelector } from "@/components/city/city-selector-store";
import {
  PickupPointSelector,
  type PickupPointDto,
} from "@/components/checkout/pickup-point-selector";
import { cn } from "@/lib/utils";
import { createOrderAction, type CheckoutState } from "./actions";

const initial: CheckoutState = {};

// Почта России отключена: для боевого расчёта нужен договор с ФГУП и
// доступ через Госуслуги (юр.лицо), которого у ИП нет. Даже расчётный
// stub вводит пользователя в заблуждение — заказы шли бы без реальной
// маршрутизации. CDEK + Boxberry + свой курьер покрывают весь ДВ.
type DeliveryMethod = "PICKUP" | "COURIER" | "CDEK" | "BOXBERRY";

const DELIVERY_META: Record<
  DeliveryMethod,
  { title: string; description: string; icon: typeof Package; pickupSource?: "OWN" | "CDEK" | "BOXBERRY" }
> = {
  PICKUP: { title: "Самовывоз", description: "С наших складов и партнёрских пунктов", icon: Package, pickupSource: "OWN" },
  COURIER: { title: "Курьером", description: "Свой курьер по Дальнему Востоку", icon: Truck },
  CDEK: { title: "СДЭК", description: "В пункт выдачи СДЭК в вашем городе", icon: Truck, pickupSource: "CDEK" },
  BOXBERRY: { title: "Boxberry", description: "В пункт выдачи Boxberry", icon: Truck, pickupSource: "BOXBERRY" },
};

type Quote = {
  method: DeliveryMethod | "POST";
  available: boolean;
  priceRub: number;
  freeOver?: number;
  periodLabel: string;
  note?: string;
};

const PAYMENT = [
  { value: "YOOKASSA", title: "Картой онлайн", desc: "ЮKassa: МИР, Visa, MC, СБП", icon: CreditCard },
  { value: "CASH", title: "Наличными", desc: "При получении", icon: Banknote },
  { value: "TRANSFER", title: "Безнал", desc: "Для юрлиц по реквизитам", icon: Wallet },
] as const;

type SavedAddress = {
  id: string;
  cityId: string | null;
  cityName: string;
  region: string | null;
  street: string;
  house: string | null;
  apartment: string | null;
  postalCode: string | null;
  isDefault: boolean;
};

export function CheckoutForm({
  defaultName,
  defaultEmail,
  defaultPhone,
  savedAddresses,
}: {
  defaultName: string;
  defaultEmail: string;
  defaultPhone?: string;
  savedAddresses: SavedAddress[];
}) {
  const items = useCart((s) => s.items);
  const subtotal = useCart(selectSubtotal);
  const discount = useCart(selectDiscount);
  const coupon = useCart((s) => s.coupon);
  const couponCode = coupon?.code ?? "";
  const removeCoupon = useCart((s) => s.removeCoupon);
  const city = useCity((s) => s.city);
  const openCitySelector = useCitySelector((s) => s.open);

  const [state, action, pending] = useActionState(createOrderAction, initial);
  const [delivery, setDelivery] = useState<DeliveryMethod>("PICKUP");
  const [payment, setPayment] = useState<(typeof PAYMENT)[number]["value"]>("YOOKASSA");

  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const defaultAddress =
    savedAddresses.find((a) => a.isDefault) ?? savedAddresses[0] ?? null;
  const [region, setRegion] = useState(defaultAddress?.region ?? "");
  const [street, setStreet] = useState(defaultAddress?.street ?? "");
  const [house, setHouse] = useState(defaultAddress?.house ?? "");
  const [apartment, setApartment] = useState(defaultAddress?.apartment ?? "");
  const [postalCode, setPostalCode] = useState(
    defaultAddress?.postalCode ?? ""
  );
  const [selectedAddressId, setSelectedAddressId] = useState<string>(
    defaultAddress?.id ?? "new"
  );

  function applyDadataPick(p: ParsedAddress) {
    if (p.region) setRegion(p.region);
    if (p.street) setStreet(p.street);
    if (p.house) setHouse(p.house);
    if (p.apartment) setApartment(p.apartment);
    if (p.postalCode) setPostalCode(p.postalCode);
    setSelectedAddressId("new");
  }

  function applySavedAddress(id: string) {
    setSelectedAddressId(id);
    if (id === "new") {
      setRegion("");
      setStreet("");
      setHouse("");
      setApartment("");
      setPostalCode("");
      return;
    }
    const a = savedAddresses.find((x) => x.id === id);
    if (!a) return;
    setRegion(a.region ?? "");
    setStreet(a.street);
    setHouse(a.house ?? "");
    setApartment(a.apartment ?? "");
    setPostalCode(a.postalCode ?? "");
  }

  const [pickupPoint, setPickupPoint] = useState<PickupPointDto | null>(null);

  // Reset pickup point when method or city changes — selection becomes stale.
  useEffect(() => {
    setPickupPoint(null);
  }, [delivery, city?.id]);

  // Live tariff quote — debounced fetch on relevant inputs.
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [quotesLoading, setQuotesLoading] = useState(false);
  useEffect(() => {
    if (!city?.id || items.length === 0) {
      setQuotes([]);
      return;
    }
    setQuotesLoading(true);
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetch("/api/delivery/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cityId: city.id,
          totalWeightGrams: items.length * 1500,
          declaredValueRub: Math.ceil(subtotal / 100),
          postalCode: postalCode || undefined,
        }),
        signal: controller.signal,
      })
        .then((r) => r.json())
        .then(async (data: { quotes: Quote[]; stale?: boolean }) => {
          // Stale cityId (re-seed, schema change, version migration) — ask
          // the server to detect a fresh FE city and silently swap. The
          // user never sees an error toast for an internal mismatch.
          if (data.stale) {
            await reDetectCity();
            return;
          }
          setQuotes(data.quotes || []);
        })
        .catch(() => {
          /* abort or network error — keep stale quotes */
        })
        .finally(() => setQuotesLoading(false));
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [city?.id, items.length, subtotal, postalCode]);

  const currentQuote = useMemo(
    () => quotes.find((q) => q.method === delivery),
    [quotes, delivery]
  );
  const deliveryCost = currentQuote && currentQuote.available
    ? currentQuote.priceRub * 100
    : delivery === "PICKUP"
      ? 0
      : 39000;
  const total = Math.max(0, subtotal - discount) + deliveryCost;

  if (!mounted) return null;
  if (items.length === 0) {
    return (
      <div className="mt-10 rounded-2xl border border-dashed border-border p-8 text-center text-muted-foreground">
        <p>Корзина пуста — сначала выберите товары.</p>
        <Button asChild className="mt-4 rounded-full">
          <Link href="/catalog">К каталогу</Link>
        </Button>
      </div>
    );
  }

  if (!city) {
    return (
      <div className="mt-10 rounded-2xl border border-dashed border-border p-8 text-center">
        <p className="text-muted-foreground">
          Выберите город, чтобы рассчитать доставку и показать пункты выдачи.
        </p>
        <Button onClick={openCitySelector} className="mt-4 rounded-full">
          <MapPin className="mr-2 size-4" />
          Выбрать город
        </Button>
      </div>
    );
  }

  const itemsJson = JSON.stringify(
    items.map((i) => ({
      productId: i.productId,
      variantId: i.variantId ?? null,
      quantity: i.quantity,
    }))
  );

  const meta = DELIVERY_META[delivery];
  const showPickupPicker = !!meta.pickupSource;
  const showAddressFields = delivery === "COURIER";

  return (
    <form action={action} className="mt-8 grid gap-8 lg:grid-cols-[1fr_360px]">
      <input type="hidden" name="items" value={itemsJson} />
      <input type="hidden" name="deliveryMethod" value={delivery} />
      <input type="hidden" name="paymentMethod" value={payment} />
      <input type="hidden" name="countryCode" value="RU" />
      <input type="hidden" name="cityId" value={city.id} />
      <input type="hidden" name="cityName" value={city.name} />
      <input type="hidden" name="region" value={region || city.region || ""} />
      {pickupPoint && (
        <>
          <input type="hidden" name="pickupPointId" value={pickupPoint.id} />
          <input type="hidden" name="pickupPointAddress" value={pickupPoint.address} />
        </>
      )}
      {couponCode && <input type="hidden" name="couponCode" value={couponCode} />}

      <div className="space-y-8">
        {/* Recipient */}
        <section>
          <h2 className="font-heading text-lg font-semibold">Получатель</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <Field name="fullName" label="ФИО" defaultValue={defaultName} required error={state.fieldErrors?.fullName} />
            <div className="space-y-1.5">
              <Label htmlFor="phone">
                Телефон <span className="text-destructive">*</span>
              </Label>
              <PhoneInput id="phone" name="phone" required defaultValue={defaultPhone} />
              {state.fieldErrors?.phone && (
                <p className="text-xs text-destructive">{state.fieldErrors.phone}</p>
              )}
            </div>
            <Field name="email" label="Email" type="email" defaultValue={defaultEmail} required error={state.fieldErrors?.email} />
          </div>
        </section>

        <Separator />

        {/* Current city */}
        <section className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="font-heading text-lg font-semibold">Доставка в город</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              <span className="font-medium text-foreground">{city.name}</span>
              {city.region && <span className="text-muted-foreground"> · {city.region}</span>}
            </p>
          </div>
          <Button
            type="button"
            onClick={openCitySelector}
            variant="outline"
            className="shrink-0 rounded-full"
          >
            Изменить
          </Button>
        </section>

        <Separator />

        {/* Delivery method picker — uses live quotes */}
        <section>
          <h2 className="font-heading text-lg font-semibold">Способ доставки</h2>
          <div className="mt-4 grid gap-3">
            {(Object.keys(DELIVERY_META) as DeliveryMethod[]).map((method) => {
              const m = DELIVERY_META[method];
              const q = quotes.find((qq) => qq.method === method);
              const isActive = delivery === method;
              const Icon = m.icon;
              // While quotes are still loading we can't tell yet — keep
              // every method enabled. After the response: an absent quote
              // means the method is unconfigured for this city (Boxberry
              // without `boxberryCode` / без токена), an `available:false`
              // quote means the upstream API said no. Both must be unselectable
              // so the user never lands on an empty pickup-points list.
              const hasQuote = q !== undefined;
              const disabled =
                !quotesLoading && (!hasQuote || !q.available);
              return (
                <label
                  key={method}
                  className={cn(
                    "flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition",
                    disabled && "cursor-not-allowed opacity-60",
                    isActive
                      ? "border-foreground bg-secondary/40"
                      : "border-border bg-card hover:border-foreground/50"
                  )}
                >
                  <input
                    type="radio"
                    className="mt-1"
                    name="deliveryRadio"
                    checked={isActive}
                    disabled={disabled}
                    onChange={() => setDelivery(method)}
                  />
                  <div className="flex-1">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="flex items-center gap-2 font-medium">
                        <Icon className="size-4" />
                        {m.title}
                      </span>
                      <PriceTag quote={q} loading={quotesLoading} method={method} />
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {q?.note ?? m.description}
                      {q?.periodLabel && q.available && ` · ${q.periodLabel}`}
                    </p>
                  </div>
                </label>
              );
            })}
          </div>
        </section>

        {/* Pickup point picker (CDEK/Boxberry/own) */}
        {showPickupPicker && meta.pickupSource && (
          <section>
            <h3 className="font-heading text-base font-semibold">
              Выберите пункт выдачи в городе {city.name}
            </h3>
            <div className="mt-4">
              <PickupPointSelector
                cityId={city.id}
                cityName={city.name}
                source={meta.pickupSource}
                selectedId={pickupPoint?.id ?? null}
                onSelect={setPickupPoint}
              />
            </div>
          </section>
        )}

        {/* Address (courier only). Saved-address picker on top — single
            Dadata-powered input below for new ones. Apartment field is
            ALWAYS shown but auto-fills from Dadata's `flat` if user typed
            it in the suggestion (e.g. "ул. Светланская, 4 кв 1"); for
            office buildings the user fills it manually. */}
        {showAddressFields && (
          <section>
            <h2 className="font-heading text-lg font-semibold">Адрес доставки</h2>

            {savedAddresses.length > 0 && (
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                {savedAddresses.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => applySavedAddress(a.id)}
                    className={cn(
                      "rounded-2xl border p-3 text-left text-xs transition",
                      selectedAddressId === a.id
                        ? "border-foreground bg-secondary/40"
                        : "border-border bg-card hover:border-foreground/40"
                    )}
                  >
                    <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-muted-foreground">
                      <MapPin className="size-3" />
                      {a.cityName}
                      {a.isDefault && (
                        <span className="ml-1 rounded-full bg-success/15 px-1.5 py-0.5 text-[9px] text-success">
                          по умолчанию
                        </span>
                      )}
                    </div>
                    <p className="mt-1 line-clamp-2 text-sm leading-snug">
                      {[a.street, a.house, a.apartment && `кв. ${a.apartment}`]
                        .filter(Boolean)
                        .join(", ")}
                    </p>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => applySavedAddress("new")}
                  className={cn(
                    "rounded-2xl border border-dashed p-3 text-left text-xs transition",
                    selectedAddressId === "new"
                      ? "border-foreground bg-secondary/40"
                      : "border-border bg-card hover:border-foreground/40"
                  )}
                >
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                    Новый адрес
                  </p>
                  <p className="mt-1 text-sm">Ввести адрес вручную</p>
                </button>
              </div>
            )}

            <div className="mt-4 space-y-3">
              {selectedAddressId === "new" && (
                <>
                  <AddressSuggest
                    name="addressFull"
                    label="Адрес (улица, дом, кв.)"
                    placeholder={`${city.name}, ул. Светланская, 4, кв 1`}
                    onPick={applyDadataPick}
                  />
                  <p className="-mt-1 text-xs text-muted-foreground">
                    Начните вводить адрес — выберите подсказку из списка,
                    чтобы автоматически распознать улицу, дом, квартиру и
                    индекс. Сохраним для следующих заказов.
                  </p>
                </>
              )}
              {street && (
                <div className="rounded-xl border border-border bg-secondary/30 px-3 py-2 text-xs">
                  <span className="font-medium text-foreground">Распознан:</span>{" "}
                  <span className="text-muted-foreground">
                    {[street, house, apartment && `кв. ${apartment}`]
                      .filter(Boolean)
                      .join(", ")}
                    {postalCode && ` · ${postalCode}`}
                  </span>
                </div>
              )}
              <div className="grid grid-cols-2 gap-4">
                <ControlledField
                  name="apartment"
                  label="Квартира / офис"
                  value={apartment}
                  onChange={setApartment}
                  placeholder="например, 14"
                />
                <ControlledField
                  name="postalCode"
                  label="Индекс"
                  value={postalCode}
                  onChange={setPostalCode}
                  placeholder="690000"
                />
              </div>
              <input type="hidden" name="street" value={street} />
              <input type="hidden" name="house" value={house} />
              {(state.fieldErrors?.street || state.fieldErrors?.house) && (
                <p className="text-xs text-destructive">
                  Не удалось распознать адрес — выберите подсказку из списка
                  или уточните улицу и дом.
                </p>
              )}
            </div>
          </section>
        )}

        {!showAddressFields && (
          <input type="hidden" name="postalCode" value={postalCode} />
        )}

        <Separator />

        {/* Payment */}
        <section>
          <h2 className="font-heading text-lg font-semibold">Способ оплаты</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {PAYMENT.map((p) => (
              <label
                key={p.value}
                className={cn(
                  "flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition",
                  payment === p.value
                    ? "border-foreground bg-secondary/40"
                    : "border-border bg-card hover:border-foreground/50"
                )}
              >
                <input
                  type="radio"
                  className="mt-1"
                  name="paymentRadio"
                  checked={payment === p.value}
                  onChange={() => setPayment(p.value)}
                />
                <div className="flex-1">
                  <div className="flex items-center gap-2 font-medium">
                    <p.icon className="size-4" />
                    {p.title}
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">{p.desc}</p>
                </div>
              </label>
            ))}
          </div>

          {/* B2B-блок: появляется только при выборе «Безнал». На сервере
              superRefine требует поля только при isLegalEntity = true. */}
          {payment === "TRANSFER" && (
            <div className="mt-4 rounded-2xl border border-border bg-secondary/20 p-4">
              <label className="flex items-start gap-2 text-sm">
                <input
                  type="checkbox"
                  className="mt-1"
                  name="isLegalEntity"
                  defaultChecked
                />
                <span>
                  Я оплачиваю как юридическое лицо или ИП — пришлите счёт на оплату по реквизитам
                </span>
              </label>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Label htmlFor="legalName">Название организации</Label>
                  <Input id="legalName" name="legalName" placeholder='ООО «Ромашка»' />
                </div>
                <div>
                  <Label htmlFor="legalInn">ИНН</Label>
                  <Input
                    id="legalInn"
                    name="legalInn"
                    inputMode="numeric"
                    pattern="\d{10}|\d{12}"
                    placeholder="10 или 12 цифр"
                  />
                </div>
                <div>
                  <Label htmlFor="legalKpp">КПП (только для юр.лиц)</Label>
                  <Input
                    id="legalKpp"
                    name="legalKpp"
                    inputMode="numeric"
                    pattern="\d{9}"
                    placeholder="9 цифр"
                  />
                </div>
                <div className="sm:col-span-2">
                  <Label htmlFor="legalAddress">Юридический адрес</Label>
                  <Input
                    id="legalAddress"
                    name="legalAddress"
                    placeholder="г. Москва, ул. Тверская, д. 1"
                  />
                </div>
                <div className="sm:col-span-2">
                  <Label htmlFor="legalBankName">Банк (необязательно)</Label>
                  <Input id="legalBankName" name="legalBankName" placeholder="ПАО Сбербанк" />
                </div>
                <div>
                  <Label htmlFor="legalBankAccount">Расчётный счёт</Label>
                  <Input
                    id="legalBankAccount"
                    name="legalBankAccount"
                    inputMode="numeric"
                    pattern="\d{20}"
                    placeholder="20 цифр"
                  />
                </div>
                <div>
                  <Label htmlFor="legalBankBik">БИК</Label>
                  <Input
                    id="legalBankBik"
                    name="legalBankBik"
                    inputMode="numeric"
                    pattern="\d{9}"
                    placeholder="9 цифр"
                  />
                </div>
              </div>

              <p className="mt-3 text-xs text-muted-foreground">
                После оформления заказа мы пришлём вам PDF-счёт на email. Оплата — в течение
                5 рабочих дней.
              </p>
            </div>
          )}

          {/* CASH + CDEK: предупреждаем что плательщик передаст деньги в ПВЗ
              (наложенный платёж). UI-инфо, серверу не нужно — он сам видит
              комбинацию payment+delivery и проставляет codAmount. */}
          {payment === "CASH" && delivery === "CDEK" && (
            <p className="mt-3 rounded-xl border border-amber-300/60 bg-amber-50 p-3 text-sm text-amber-900">
              <strong>Наложенный платёж.</strong> Оплата происходит в ПВЗ СДЭК при получении
              посылки. Курьеру СДЭК передаётся сумма заказа — мы пометим это в заявке.
            </p>
          )}
        </section>

        <Separator />

        {/* Comment */}
        <section>
          <Label htmlFor="comment">Комментарий к заказу</Label>
          <Textarea
            id="comment"
            name="comment"
            rows={3}
            placeholder="Удобное время звонка, пожелания по доставке…"
            className="mt-2"
          />
        </section>

        {state.error && (
          <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {state.error}
          </p>
        )}
      </div>

      {/* Summary */}
      <aside className="self-start rounded-2xl border border-border bg-card p-5 lg:sticky lg:top-[var(--sticky-top)] lg:p-6">
        <h2 className="font-heading text-lg font-semibold">Итог</h2>

        <ul className="mt-4 max-h-72 space-y-3 overflow-auto pr-1 text-sm">
          {items.map((i) => (
            <li key={`${i.productId}-${i.variantId ?? "default"}`} className="flex justify-between gap-3">
              <span className="line-clamp-2 text-muted-foreground">
                {i.name} × {i.quantity}
              </span>
              <span className="shrink-0 font-medium">
                {formatPrice(i.unitPrice * i.quantity)}
              </span>
            </li>
          ))}
        </ul>

        <Separator className="my-5" />
        <dl className="space-y-3 text-sm">
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Товары</dt>
            <dd className="font-medium">{formatPrice(subtotal)}</dd>
          </div>
          {coupon && discount > 0 && (
            <div className="flex justify-between">
              <dt className="flex items-center gap-1.5 text-success">
                <Tag className="size-3.5" />
                Промокод {coupon.code}
              </dt>
              <dd className="font-medium text-success">−{formatPrice(discount)}</dd>
            </div>
          )}
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Доставка</dt>
            <dd className="font-medium">
              {deliveryCost === 0 ? (
                <span className="text-success">Бесплатно</span>
              ) : (
                formatPrice(deliveryCost)
              )}
            </dd>
          </div>
        </dl>
        {coupon && (
          <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-success/30 bg-success/5 px-3 py-2 text-xs">
            <span className="flex items-center gap-1.5 text-success">
              <Tag className="size-3.5" />
              Применён: <span className="font-mono font-semibold">{coupon.code}</span>
            </span>
            <button
              type="button"
              onClick={() => {
                removeCoupon();
                toast("Промокод снят", { description: coupon.code, duration: 2400 });
              }}
              aria-label="Убрать промокод"
              className="grid size-6 place-items-center rounded-full text-muted-foreground transition hover:bg-background hover:text-foreground"
            >
              <X className="size-3.5" />
            </button>
          </div>
        )}
        <Separator className="my-5" />
        <div className="flex items-end justify-between">
          <span className="text-sm text-muted-foreground">К оплате</span>
          <span className="font-heading text-2xl font-bold">{formatPrice(total)}</span>
        </div>
        <Button
          type="submit"
          disabled={pending || (showPickupPicker && !pickupPoint)}
          className="mt-5 h-12 w-full rounded-full bg-foreground text-background hover:bg-foreground/90"
        >
          {pending
            ? "Оформляем…"
            : showPickupPicker && !pickupPoint
              ? "Выберите пункт выдачи"
              : "Подтвердить и оплатить"}
        </Button>
      </aside>
    </form>
  );
}

function PriceTag({
  quote,
  loading,
  method,
}: {
  quote: Quote | undefined;
  loading: boolean;
  method: DeliveryMethod;
}) {
  if (!quote && loading) {
    return <span className="text-xs text-muted-foreground">Расчёт…</span>;
  }
  if (!quote) {
    return <span className="text-xs text-muted-foreground">—</span>;
  }
  if (!quote.available) {
    return <span className="text-xs text-muted-foreground">Недоступно</span>;
  }
  if (quote.priceRub === 0) {
    return <span className="text-sm font-semibold text-success">Бесплатно</span>;
  }
  if (method === "PICKUP") {
    return <span className="text-sm font-semibold text-success">Бесплатно</span>;
  }
  return (
    <span className="text-sm font-semibold tabular-nums">{quote.priceRub} ₽</span>
  );
}

function Field({
  name,
  label,
  type = "text",
  required,
  defaultValue,
  placeholder,
  error,
}: {
  name: string;
  label: string;
  type?: string;
  required?: boolean;
  defaultValue?: string;
  placeholder?: string;
  error?: string;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={name}>
        {label}
        {required && <span className="text-destructive"> *</span>}
      </Label>
      <Input
        id={name}
        name={name}
        type={type}
        required={required}
        defaultValue={defaultValue}
        placeholder={placeholder}
      />
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

function ControlledField({
  name,
  label,
  required,
  value,
  onChange,
  placeholder,
  error,
}: {
  name: string;
  label: string;
  required?: boolean;
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  error?: string;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={name}>
        {label}
        {required && <span className="text-destructive"> *</span>}
      </Label>
      <Input
        id={name}
        name={name}
        required={required}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
      />
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
