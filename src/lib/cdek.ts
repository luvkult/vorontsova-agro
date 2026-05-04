// CDEK API v2 client. Targets the public test sandbox (api.edu.cdek.ru) by
// default; flip CDEK_BASE_URL + creds to switch to production. Implements
// the slice we need: OAuth, pickup-point list, tariff calc, order create,
// status lookup. Webhook signature verification lives in api/cdek/webhook.

const BASE_URL = process.env.CDEK_BASE_URL || "https://api.edu.cdek.ru/v2";
const CLIENT_ID = process.env.CDEK_CLIENT_ID;
const CLIENT_SECRET = process.env.CDEK_CLIENT_SECRET;

export const SENDER_CITY_CODE = Number(process.env.CDEK_SENDER_CITY_CODE) || 75;
export const SENDER_POSTAL_CODE = process.env.CDEK_SENDER_POSTAL_CODE || "690000";

let cachedToken: { value: string; expiresAt: number } | null = null;

class CdekError extends Error {
  constructor(message: string, public status?: number, public body?: unknown) {
    super(message);
    this.name = "CdekError";
  }
}

async function getToken(): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) {
    return cachedToken.value;
  }
  if (!CLIENT_ID || !CLIENT_SECRET) {
    throw new CdekError("CDEK creds missing — set CDEK_CLIENT_ID and CDEK_CLIENT_SECRET");
  }
  const params = new URLSearchParams({
    grant_type: "client_credentials",
    client_id: CLIENT_ID,
    client_secret: CLIENT_SECRET,
  });
  const res = await fetch(`${BASE_URL}/oauth/token?parameters`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: params.toString(),
  });
  if (!res.ok) {
    throw new CdekError(`CDEK auth failed: ${res.status}`, res.status, await safeText(res));
  }
  const json = (await res.json()) as { access_token: string; expires_in: number };
  cachedToken = {
    value: json.access_token,
    expiresAt: Date.now() + json.expires_in * 1000,
  };
  return cachedToken.value;
}

async function request<T>(
  path: string,
  init: RequestInit & { query?: Record<string, string | number | boolean | undefined> } = {}
): Promise<T> {
  const token = await getToken();
  const url = new URL(`${BASE_URL}${path}`);
  if (init.query) {
    for (const [k, v] of Object.entries(init.query)) {
      if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
    }
  }
  const res = await fetch(url.toString(), {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Accept: "application/json",
      ...(init.headers || {}),
    },
  });
  if (!res.ok) {
    throw new CdekError(`CDEK ${path} failed: ${res.status}`, res.status, await safeText(res));
  }
  return res.json() as Promise<T>;
}

async function safeText(res: Response): Promise<string> {
  try {
    return await res.text();
  } catch {
    return "";
  }
}

// =============================================================================
// Pickup points (deliverypoints)
// =============================================================================

export type CdekDeliveryPoint = {
  code: string;
  name: string;
  type: "PVZ" | "POSTAMAT";
  location: {
    country_code: string;
    city_code: number;
    city: string;
    postal_code?: string;
    longitude: number;
    latitude: number;
    address: string;
    address_full: string;
  };
  work_time: string;
  work_time_list?: Array<{ day: number; time: string }>;
  phones?: Array<{ number: string; additional?: string }>;
  have_cashless: boolean;
  have_cash: boolean;
  is_dressing_room?: boolean;
  is_handout: boolean;
  is_reception: boolean;
  office_image_list?: Array<{ url: string }>;
  weight_min?: number;
  weight_max?: number;
};

export async function getPickupPoints(cityCode: number): Promise<CdekDeliveryPoint[]> {
  return request<CdekDeliveryPoint[]>("/deliverypoints", {
    method: "GET",
    query: { city_code: cityCode, is_handout: true, type: "ALL" },
  });
}

// =============================================================================
// Tariff calculator
// =============================================================================

export type CdekPackage = {
  weight: number; // grams
  length?: number; // cm
  width?: number;
  height?: number;
};

export type CdekTariffRequest = {
  fromCityCode: number;
  toCityCode: number;
  toPostalCode?: string;
  packages: CdekPackage[];
  // Tariff codes used most often:
  //   136 — door to PVZ (delivery to pickup point)
  //   137 — PVZ to door (we don't use)
  //   139 — door to door (courier)
  tariffCode: number;
};

export type CdekTariffResponse = {
  delivery_sum: number; // RUB (not kopecks)
  total_sum: number;
  period_min: number;
  period_max: number;
  weight_calc: number;
  errors?: Array<{ code: string; message: string }>;
};

export async function calculateTariff(input: CdekTariffRequest): Promise<CdekTariffResponse> {
  const body = {
    type: 1, // 1 = "интернет-магазин"
    currency: 1, // 1 = RUB
    tariff_code: input.tariffCode,
    from_location: { code: input.fromCityCode },
    to_location: {
      code: input.toCityCode,
      ...(input.toPostalCode ? { postal_code: input.toPostalCode } : {}),
    },
    packages: input.packages.map((p) => ({
      weight: p.weight,
      length: p.length,
      width: p.width,
      height: p.height,
    })),
  };
  return request<CdekTariffResponse>("/calculator/tariff", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

// =============================================================================
// Order create
// =============================================================================

export type CdekOrderInput = {
  type: 1 | 2; // 1 = "интернет-магазин", 2 = "доставка"
  number: string; // our internal order number
  tariffCode: number;
  recipient: {
    name: string;
    phones: Array<{ number: string }>;
    email?: string;
  };
  fromLocation: { code: number; address: string };
  toLocation: { code: number; postal_code?: string; address: string };
  pickupPointCode?: string; // when delivering to PVZ
  packages: Array<{
    number: string;
    weight: number; // grams
    length?: number;
    width?: number;
    height?: number;
    items: Array<{
      name: string;
      ware_key: string;
      cost: number; // RUB
      amount: number;
      payment: { value: number };
      weight: number; // grams
    }>;
  }>;
};

export type CdekOrderResponse = {
  entity?: { uuid: string };
  requests?: Array<{
    request_uuid?: string;
    state: string;
    type: string;
    errors?: Array<{ code: string; message: string }>;
  }>;
};

export async function createOrder(input: CdekOrderInput): Promise<CdekOrderResponse> {
  const body: Record<string, unknown> = {
    type: input.type,
    number: input.number,
    tariff_code: input.tariffCode,
    recipient: input.recipient,
    from_location: { code: input.fromLocation.code, address: input.fromLocation.address },
    to_location: {
      code: input.toLocation.code,
      ...(input.toLocation.postal_code ? { postal_code: input.toLocation.postal_code } : {}),
      address: input.toLocation.address,
    },
    packages: input.packages,
  };
  if (input.pickupPointCode) {
    body.delivery_point = input.pickupPointCode;
  }
  return request<CdekOrderResponse>("/orders", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

// =============================================================================
// Order status lookup
// =============================================================================

export type CdekOrderInfo = {
  entity?: {
    uuid: string;
    cdek_number?: string;
    statuses?: Array<{ code: string; name: string; date_time: string }>;
  };
};

export async function getOrderInfo(uuid: string): Promise<CdekOrderInfo> {
  return request<CdekOrderInfo>(`/orders/${uuid}`, { method: "GET" });
}

// =============================================================================
// Status mapping
// =============================================================================

// CDEK status codes → our OrderStatus. See CDEK API docs section "Статусы заказа".
// "ACCEPTED" / "CREATED" → PROCESSING (CDEK accepted the order from us)
// "RECEIVED_AT_SHIPMENT_WAREHOUSE" / "READY_FOR_SHIPMENT_*" → PROCESSING
// "TAKEN_BY_TRANSPORTER" / "SENT_TO_TRANSIT_CITY" / "ACCEPTED_AT_TRANSIT_CITY" → SHIPPED
// "DELIVERED" → DELIVERED
// "NOT_DELIVERED" → CANCELLED (with cancellation reason from message)
export const CDEK_STATUS_TO_ORDER: Record<string, "PROCESSING" | "SHIPPED" | "DELIVERED" | "CANCELLED"> = {
  ACCEPTED: "PROCESSING",
  CREATED: "PROCESSING",
  RECEIVED_AT_SHIPMENT_WAREHOUSE: "PROCESSING",
  READY_FOR_SHIPMENT_AT_SHIPMENT_WAREHOUSE: "PROCESSING",
  READY_FOR_SHIPMENT_AT_SENDER_WAREHOUSE: "PROCESSING",
  TAKEN_BY_TRANSPORTER: "SHIPPED",
  SENT_TO_TRANSIT_CITY: "SHIPPED",
  ACCEPTED_AT_TRANSIT_WAREHOUSE: "SHIPPED",
  RECEIVED_AT_TRANSIT_WAREHOUSE: "SHIPPED",
  READY_FOR_SHIPMENT_IN_TRANSIT_CITY: "SHIPPED",
  TAKEN_BY_COURIER: "SHIPPED",
  ARRIVED_AT_RECEIVER_CITY: "SHIPPED",
  ACCEPTED_AT_PICK_UP_POINT: "SHIPPED",
  DELIVERED: "DELIVERED",
  NOT_DELIVERED: "CANCELLED",
};

export function trackingUrlFor(uuid?: string | null, cdekNumber?: string | null): string | null {
  const id = cdekNumber || uuid;
  if (!id) return null;
  return `https://www.cdek.ru/ru/tracking?order_id=${encodeURIComponent(id)}`;
}

export const TARIFF = {
  DOOR_TO_PVZ: 136, // delivery to pickup point
  DOOR_TO_DOOR: 139, // courier
  PVZ_TO_DOOR: 137, // we don't use (return delivery)
  EXPRESS_DOOR_DOOR: 233, // express courier
} as const;

export const cdekErrorClass = CdekError;
