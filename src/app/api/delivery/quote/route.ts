import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import * as cdek from "@/lib/cdek";
import * as boxberry from "@/lib/boxberry";
import { SITE } from "@/lib/site";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Почта России отключена в UI — для боевого расчёта нужен договор с ФГУП
// и API через Госуслуги (юр.лицо). См. checkout/form.tsx
type Quote = {
  method: "PICKUP" | "COURIER" | "CDEK" | "BOXBERRY";
  available: boolean;
  priceRub: number;
  freeOver?: number;
  periodLabel: string;
  note?: string;
};

type Body = {
  cityId?: string;
  citySlug?: string;
  totalWeightGrams: number;
  declaredValueRub: number;
  postalCode?: string;
};

export async function POST(req: NextRequest) {
  let body: Body;
  try {
    body = (await req.json()) as Body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const weight = Math.max(500, Math.round(body.totalWeightGrams || 1000));
  const declared = Math.max(1, Math.round(body.declaredValueRub || 1));

  const city = await resolveCity(body);
  // Same fail-soft semantics as pickup-points: stale cityId in client store
  // shouldn't crash the checkout — return zero quotes + a hint flag and let
  // the UI prompt re-selection.
  if (!city) {
    return NextResponse.json(
      { city: null, quotes: [], stale: true },
      { status: 200 }
    );
  }

  const quotes: Quote[] = [];

  // PICKUP — free, OWN points; available only if city has any.
  const pickupPointsCount = await db.pickupPoint.count({
    where: { cityId: city.id, source: "OWN", isActive: true },
  });
  quotes.push({
    method: "PICKUP",
    available: pickupPointsCount > 0,
    priceRub: 0,
    periodLabel: "Готово к выдаче в течение дня",
    note: pickupPointsCount > 0
      ? `${pickupPointsCount} ${pickupPointsCount === 1 ? "пункт" : pickupPointsCount < 5 ? "пункта" : "пунктов"} в городе`
      : "Нет пунктов в этом городе",
  });

  // COURIER — own courier, only Far East cities.
  const courierAvailable = !!city.isFarEast;
  const courierPrice =
    declared >= SITE.freeDeliveryFrom / 100 ? 0 : SITE.deliveryFlatRub;
  quotes.push({
    method: "COURIER",
    available: courierAvailable,
    priceRub: courierPrice,
    freeOver: SITE.freeDeliveryFrom / 100,
    periodLabel: "1–2 дня",
    note: courierAvailable
      ? "Свой курьер по ДВ"
      : "Курьер доступен только по ДВ",
  });

  // CDEK — real API call to test sandbox.
  if (city.cdekCode) {
    try {
      const tariff = await cdek.calculateTariff({
        fromCityCode: cdek.SENDER_CITY_CODE,
        toCityCode: city.cdekCode,
        toPostalCode: body.postalCode,
        packages: [{ weight, length: 30, width: 20, height: 15 }],
        tariffCode: cdek.TARIFF.DOOR_TO_PVZ,
      });
      if (tariff.errors?.length) {
        quotes.push({
          method: "CDEK",
          available: false,
          priceRub: 0,
          periodLabel: "—",
          note: "Расчёт временно недоступен",
        });
      } else {
        quotes.push({
          method: "CDEK",
          available: true,
          priceRub: Math.ceil(tariff.delivery_sum),
          periodLabel: `${tariff.period_min}–${tariff.period_max} дней`,
          note: "Доставка до ПВЗ СДЭК",
        });
      }
    } catch {
      quotes.push({
        method: "CDEK",
        available: false,
        priceRub: 0,
        periodLabel: "—",
        note: "СДЭК сейчас недоступен",
      });
    }
  }

  // Boxberry — only if token configured.
  if (boxberry.isBoxberryConfigured() && city.boxberryCode) {
    const result = await boxberry.calculateTariff({
      toCityCode: city.boxberryCode,
      weight,
      declaredValue: declared,
    });
    if (result) {
      quotes.push({
        method: "BOXBERRY",
        available: true,
        priceRub: Math.ceil(result.price),
        periodLabel: `${result.deliveryPeriod} дн.`,
        note: "Доставка до ПВЗ Boxberry",
      });
    }
  }

  return NextResponse.json({ city: { id: city.id, name: city.name }, quotes });
}

async function resolveCity(body: Body) {
  if (body.cityId) {
    return db.city.findUnique({ where: { id: body.cityId } });
  }
  if (body.citySlug) {
    return db.city.findUnique({ where: { slug: body.citySlug } });
  }
  return null;
}
