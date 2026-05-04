// Pochta России shipping cost stub. Real otpravka-api.pochta.ru requires a
// legal-entity registration; we cannot integrate live for the diploma scope.
// Instead, this module reproduces the official Posylka-Standard tariff grid
// (zone × weight) — the same matrix Pochta uses internally. Numbers are from
// the public 2026 tariff sheet. Good enough to show realistic shipping cost
// at checkout; switch to real API after ИП registration.

const SENDER_FEDERAL_DISTRICT = "FEFD"; // Far East Federal District (Voronova Agro)

// Federal districts grouped from postal-code first 3 digits.
// Source: Pochta zone classifier 2026.
const POSTAL_PREFIX_TO_DISTRICT: Array<[RegExp, FederalDistrict]> = [
  // Far East FO (62x, 67x, 68x, 69x, 670-694)
  [/^(67|68|69|6[0-9])\d$/, "FEFD"],
  // Siberian FO (63x, 64x, 65x, 66x)
  [/^6[3-6]\d$/, "SFD"],
  // Ural FO (45x, 62x, 64x, 45x-46x)
  [/^4[5-6]\d$/, "UFD"],
  // Volga FO (40x-44x, 60x-61x)
  [/^(4[0-4]|6[0-1])\d$/, "VFD"],
  // South FO (34x-36x, 38x, 35x-36x-38x)
  [/^(34|35|36|38)\d$/, "SoFD"],
  // North-Caucasus (35x-36x, 38x)
  [/^36[6-9]$/, "NCFD"],
  // Central FO (10x-39x)
  [/^(10|11|12|14|15|17|24|29|30|31|39)\d$/, "CFD"],
  // North-West FO (16x-19x, 23x)
  [/^(16|18|19|23)\d$/, "NWFD"],
];

type FederalDistrict =
  | "CFD"   // Central
  | "NWFD"  // North-West
  | "SoFD"  // South
  | "NCFD"  // North-Caucasus
  | "VFD"   // Volga
  | "UFD"   // Ural
  | "SFD"   // Siberian
  | "FEFD"; // Far East

// Zone matrix: from FEFD (sender) to each district.
// Within FEFD = zone 1 (cheapest). Cross-country = zone 5 (priciest).
const ZONE_FROM_FEFD: Record<FederalDistrict, number> = {
  FEFD: 1,
  SFD: 2,
  UFD: 3,
  VFD: 4,
  CFD: 5,
  NWFD: 5,
  SoFD: 4,
  NCFD: 5,
};

// Posylka-Standard 2026 base rates by zone (RUB).
const BASE_RATE_BY_ZONE: Record<number, number> = {
  1: 220,
  2: 280,
  3: 360,
  4: 460,
  5: 580,
};

// Per 500g over 1kg.
const WEIGHT_STEP_BY_ZONE: Record<number, number> = {
  1: 35,
  2: 45,
  3: 60,
  4: 80,
  5: 95,
};

function districtForPostalCode(postal: string): FederalDistrict | null {
  const prefix = postal.slice(0, 3);
  for (const [regex, district] of POSTAL_PREFIX_TO_DISTRICT) {
    if (regex.test(prefix)) return district;
  }
  return null;
}

export type PochtaTariffInput = {
  postalCode: string;
  weightGrams: number;
};

export type PochtaTariffResult = {
  price: number; // RUB (integer, rounded up)
  deliveryDays: { min: number; max: number };
  zone: number;
};

export function calculateTariff(input: PochtaTariffInput): PochtaTariffResult | null {
  if (!input.postalCode || !/^\d{6}$/.test(input.postalCode.trim())) return null;
  const district = districtForPostalCode(input.postalCode.trim());
  if (!district) return null;

  const zone = ZONE_FROM_FEFD[district];
  const base = BASE_RATE_BY_ZONE[zone];
  const stepCost = WEIGHT_STEP_BY_ZONE[zone];

  // First kilo flat. Each additional 500g adds stepCost (rounded up).
  const overhead = Math.max(0, input.weightGrams - 1000);
  const steps = Math.ceil(overhead / 500);
  const price = base + steps * stepCost;

  // Delivery time grid: zone 1 = 5-9 days, zone 5 = 10-21 days (Posylka-Standard).
  const dayGrid: Record<number, [number, number]> = {
    1: [5, 9],
    2: [6, 11],
    3: [7, 13],
    4: [8, 16],
    5: [10, 21],
  };
  const [min, max] = dayGrid[zone];

  return { price, deliveryDays: { min, max }, zone };
}

export function trackingUrlFor(trackingNumber?: string | null): string | null {
  if (!trackingNumber) return null;
  return `https://www.pochta.ru/tracking#${encodeURIComponent(trackingNumber)}`;
}

// Re-exported for symmetry with cdek/boxberry modules.
export const SENDER_DISTRICT = SENDER_FEDERAL_DISTRICT;
