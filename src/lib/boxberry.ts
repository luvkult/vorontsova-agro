// Boxberry API client. Free token via boxberry.ru/business/api request form.
// When BOXBERRY_TOKEN is empty, helpers return null/empty so the rest of the
// app can degrade gracefully (option just won't appear in delivery picker).

const BASE_URL = process.env.BOXBERRY_BASE_URL || "https://api.boxberry.ru/json.php";
const TOKEN = process.env.BOXBERRY_TOKEN;

export function isBoxberryConfigured(): boolean {
  return Boolean(TOKEN);
}

class BoxberryError extends Error {
  constructor(message: string, public status?: number, public body?: unknown) {
    super(message);
    this.name = "BoxberryError";
  }
}

async function call<T>(method: string, params: Record<string, string | number | undefined>): Promise<T> {
  if (!TOKEN) {
    throw new BoxberryError("Boxberry token missing — set BOXBERRY_TOKEN");
  }
  const url = new URL(BASE_URL);
  url.searchParams.set("token", TOKEN);
  url.searchParams.set("method", method);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined) url.searchParams.set(k, String(v));
  }
  const res = await fetch(url.toString(), { method: "GET" });
  if (!res.ok) {
    throw new BoxberryError(`Boxberry ${method} failed: ${res.status}`, res.status);
  }
  return res.json() as Promise<T>;
}

// =============================================================================
// Pickup points
// =============================================================================

export type BoxberryPoint = {
  Code: string;
  Name: string;
  Address: string;
  Phone?: string;
  WorkShedule?: string;
  TripDescription?: string;
  CityCode: string;
  CityName: string;
  CountryCode: string;
  GPS: string; // "lat,lng"
  OnlyPrepaidOrders: string;
  AcquiringTerminal?: string;
};

export async function getPickupPoints(cityCode?: string): Promise<BoxberryPoint[]> {
  if (!isBoxberryConfigured()) return [];
  return call<BoxberryPoint[]>("ListPoints", cityCode ? { CityCode: cityCode } : {});
}

// =============================================================================
// Tariff calculation
// =============================================================================

export type BoxberryTariffInput = {
  fromCityCode?: string; // shipper city
  toCityCode: string;
  weight: number; // grams
  declaredValue: number; // RUB
};

export type BoxberryTariffResult = {
  price: number; // RUB
  deliveryPeriod: number; // days
};

export async function calculateTariff(
  input: BoxberryTariffInput
): Promise<BoxberryTariffResult | null> {
  if (!isBoxberryConfigured()) return null;
  const result = await call<{
    price?: string | number;
    delivery_period?: string | number;
    error?: string;
  }>("DeliveryCalculation", {
    SenderCityCode: input.fromCityCode,
    RecieverCityCode: input.toCityCode,
    Weight: input.weight,
    OrderSum: input.declaredValue,
  });
  if (result.error || !result.price) return null;
  return {
    price: Number(result.price),
    deliveryPeriod: Number(result.delivery_period) || 0,
  };
}

// =============================================================================
// Status lookup
// =============================================================================

export const BOXBERRY_STATUS_TO_ORDER: Record<string, "PROCESSING" | "SHIPPED" | "DELIVERED" | "CANCELLED"> = {
  "1": "PROCESSING", // принят на складе отправителя
  "5": "SHIPPED",    // отгружен в направлении
  "10": "SHIPPED",   // прибыл в город получателя
  "12": "SHIPPED",   // ожидает получения в ПВЗ
  "76": "DELIVERED", // выдан клиенту
  "98": "CANCELLED", // возврат
};

export function trackingUrlFor(parcelId?: string | null): string | null {
  if (!parcelId) return null;
  return `https://boxberry.ru/tracking-page?id=${encodeURIComponent(parcelId)}`;
}

export const boxberryErrorClass = BoxberryError;
