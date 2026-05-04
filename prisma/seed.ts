/**
 * Alex Shop — seed
 * Заполняет БД реалистичным каталогом для диплома:
 *   - currency (RUB only)
 *   - country + cities focused on the Russian Far East
 *   - точки самовывоза во Владивостоке
 *   - бренды (Husqvarna, Stihl, Makita, Patriot и др.)
 *   - дерево категорий (силовая техника, садовый инструмент, и т.п.)
 *   - ~90 товаров с фото-плейсхолдерами
 *   - тестовые пользователи: admin@vorontsova-agro.ru / customer@example.com
 *   - демо-заказы для админки
 *
 * Запуск: npx prisma db seed
 */

import fs from "node:fs";
import path from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import bcrypt from "bcryptjs";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const db = new PrismaClient({ adapter });

// Per-product photos manually curated under public/products/. Real ones are
// >30KB; smaller files are old generic category placeholders. We map each
// product to its real photo by slug-substring match (file basename like
// `champion-bc4322` should be contained in product slug
// `motokosa-champion-bc4322-...`). Falls back to category placeholder when no
// real photo exists for the product.
const REAL_PHOTOS_DIR = path.join(process.cwd(), "public/products");
type RealPhoto = { basename: string; filename: string };
const REAL_PHOTOS: RealPhoto[] = (() => {
  try {
    return fs
      .readdirSync(REAL_PHOTOS_DIR)
      .filter((f) => /\.(jpg|jpeg|png)$/i.test(f))
      .filter((f) => {
        try {
          return fs.statSync(path.join(REAL_PHOTOS_DIR, f)).size > 30_000;
        } catch {
          return false;
        }
      })
      .map((f) => ({ filename: f, basename: f.replace(/\.(jpg|jpeg|png)$/i, "") }))
      // Longer basenames are more specific — match them first.
      .sort((a, b) => b.basename.length - a.basename.length);
  } catch {
    return [];
  }
})();

// File basenames don't always share an exact slug substring with the product
// (transliteration differs: "dalnego" vs "dv", "5-l" vs "5l", etc.). We match
// on token overlap: split both into ≥3-char tokens and count distinctive
// matches. ≥2 shared distinctive tokens, AND at least 50% of the file's
// tokens covered, is a confident match. Length-sorted iteration ensures the
// most specific filename wins.
// Reconcile naming variations between transliterated slugs and uploaded
// file names:
//   1. Cyrillic «х» (multiplication "3х4") transliterates to "h"; files use
//      Latin "x" — normalise `\dh\d` → `\dx\d`.
//   2. Multiplication sign "×" is non-alphanumeric, slug() converts it to
//      "-": "3×4" → "3-4". Files use no separator: "3x4". Normalise
//      `\d-\d` → `\dx\d`.
//   3. Number-unit pairs ("9 мл" → slug "9-ml") match files without dash
//      ("9ml") — normalise `\d-letter` → join.
// Token-level normalisation — used by tokenize(). Keeps word boundaries so
// model codes like "ano-21" stay separable into ["ano", "21"]. The
// digit-letter join is restricted to short unit suffixes ("ml", "kg", "mm",
// "g", "l") to avoid swallowing descriptor words like "850-expert".
function normalizeDimensions(s: string): string {
  return s
    .replace(/(\d)h(\d)/g, "$1x$2")
    .replace(/(\d)-(\d)/g, "$1x$2")
    .replace(/(\d)-([a-z]{1,3})(?=$|[^a-z])/g, "$1$2");
}

// Substring-path normalisation — also joins "letter-digit" model codes
// ("LC-140" → "lc140", "H-850" → "h850") so file names without that dash
// match the slug. Aggressive but only applied to the literal substring
// comparison, not to tokens that drive fuzzy scoring.
function normalizeForSubstring(s: string): string {
  return normalizeDimensions(s).replace(/([a-z])-(\d)/g, "$1$2");
}

// Small EN ↔ RU object dictionary for files whose names use English keywords
// while product names are Russian (Truper rake / fork / axe, etc.). Each pair
// expands the corpus on both sides — when a file token "rake" appears, we
// also count the slug's "grabli" token as a potential match, and vice versa.
const EN_RU_SYNONYMS: Record<string, string[]> = {
  rake: ["grabli"],
  fork: ["vily"],
  axe: ["topor"],
  saw: ["pila", "nozhovka"],
  hose: ["shlang"],
  shovel: ["lopata"],
  spade: ["lopata"],
  mask: ["maska"],
  shield: ["schitok"],
  carpenter: ["plotnitskiy"],
  garden: ["sadovyy", "sadovye"],
};
function expandSynonyms(tokens: string[]): string[] {
  const out = new Set<string>(tokens);
  for (const t of tokens) {
    const alts = EN_RU_SYNONYMS[t];
    if (alts) for (const a of alts) out.add(a);
    for (const [en, ruList] of Object.entries(EN_RU_SYNONYMS)) {
      if (ruList.includes(t)) out.add(en);
    }
  }
  return [...out];
}

function tokenize(s: string): string[] {
  return normalizeDimensions(s.toLowerCase())
    .split(/[-_\s]+/)
    .map((t) => t.replace(/[^a-z0-9]/g, ""))
    .filter((t) => t.length >= 3);
}

// Letter-only prefix of a token: "plastikovaya20l" → "plastikovaya". Used for
// stem-matching so different morphological forms ("nitril" / "nitrilovye",
// "plastik" / "plastikovaya") still pair up.
function letterPrefix(s: string): string {
  const m = s.match(/^[a-z]+/);
  return m ? m[0] : "";
}
function tokensOverlap(photoToken: string, corpus: Set<string>): boolean {
  if (corpus.has(photoToken)) return true;
  const prefix = letterPrefix(photoToken);
  if (prefix.length < 4) return false;
  for (const c of corpus) {
    const cp = letterPrefix(c);
    if (cp.length < 4) continue;
    if (cp.startsWith(prefix) || prefix.startsWith(cp)) return true;
  }
  return false;
}

function findRealPhoto(productSlug: string, productName?: string): string | null {
  const stripped = productSlug.replace(/-\d+$/, "");
  // Exact substring path on slug — fast, wins for direct matches. Single-
  // token basenames ("teplitsa", "biogumus") are too generic for substring
  // matching: they would steal every product whose slug contains the
  // category root. Require ≥1 hyphen → photo describes a specific model.
  const stripNorm = normalizeForSubstring(stripped);
  for (const p of REAL_PHOTOS) {
    if (!p.basename.includes("-")) continue;
    const baseNorm = normalizeForSubstring(p.basename);
    if (stripNorm.includes(baseNorm) || baseNorm.includes(stripNorm)) {
      return `/products/${p.filename}`;
    }
  }
  // Product slugs in seed are often abbreviated ("biogumus-5-l-69" instead
  // of the full name). Build the search corpus from the full name + slug so
  // token overlap can include "dary", "dalnego" etc. that aren't in the slug.
  const nameTransliterated = productName ? slug(productName) : "";
  const corpus = `${stripped} ${nameTransliterated}`;
  const corpusTokens = new Set(expandSynonyms(tokenize(corpus)));
  let best: { filename: string; score: number } | null = null;
  for (const p of REAL_PHOTOS) {
    const photoTokens = expandSynonyms(tokenize(p.basename));
    if (photoTokens.length === 0) continue;
    const matched = photoTokens.filter((t) => tokensOverlap(t, corpusTokens)).length;
    if (matched < 2) continue;
    const ratio = matched / photoTokens.length;
    if (ratio < 0.5) continue;
    const score = matched * 100 + Math.floor(ratio * 100);
    if (!best || score > best.score) best = { filename: p.filename, score };
  }
  return best ? `/products/${best.filename}` : null;
}

// Хелперы
const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[ё]/g, "е")
    .replace(/[а]/g, "a")
    .replace(/[б]/g, "b")
    .replace(/[в]/g, "v")
    .replace(/[г]/g, "g")
    .replace(/[д]/g, "d")
    .replace(/[е]/g, "e")
    .replace(/[ж]/g, "zh")
    .replace(/[з]/g, "z")
    .replace(/[и]/g, "i")
    .replace(/[й]/g, "y")
    .replace(/[к]/g, "k")
    .replace(/[л]/g, "l")
    .replace(/[м]/g, "m")
    .replace(/[н]/g, "n")
    .replace(/[о]/g, "o")
    .replace(/[п]/g, "p")
    .replace(/[р]/g, "r")
    .replace(/[с]/g, "s")
    .replace(/[т]/g, "t")
    .replace(/[у]/g, "u")
    .replace(/[ф]/g, "f")
    .replace(/[х]/g, "h")
    .replace(/[ц]/g, "ts")
    .replace(/[ч]/g, "ch")
    .replace(/[ш]/g, "sh")
    .replace(/[щ]/g, "sch")
    .replace(/[ъ]/g, "")
    .replace(/[ы]/g, "y")
    .replace(/[ь]/g, "")
    .replace(/[э]/g, "e")
    .replace(/[ю]/g, "yu")
    .replace(/[я]/g, "ya")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const rub = (n: number) => n * 100; // рубли → копейки
const skuCounter = { value: 1000 };
const nextSku = (prefix: string) =>
  `${prefix}-${String(skuCounter.value++).padStart(5, "0")}`;

// ===========================================================================
async function clean() {
  // Чистим в порядке зависимостей
  await db.supportMessage.deleteMany();
  await db.supportTicket.deleteMany();
  await db.supportTicketCounter.deleteMany();
  await db.cannedResponse.deleteMany();
  await db.orderStatusHistory.deleteMany();
  await db.orderItem.deleteMany();
  await db.order.deleteMany();
  await db.orderCounter.deleteMany();
  await db.cartItem.deleteMany();
  await db.cart.deleteMany();
  await db.wishlistItem.deleteMany();
  await db.reviewImage.deleteMany();
  await db.review.deleteMany();
  await db.variantAttributeValue.deleteMany();
  await db.productAttribute.deleteMany();
  await db.productVariant.deleteMany();
  await db.productImage.deleteMany();
  await db.product.deleteMany();
  await db.category.deleteMany();
  await db.brand.deleteMany();
  await db.attributeValue.deleteMany();
  await db.attribute.deleteMany();
  await db.coupon.deleteMany();
  await db.address.deleteMany();
  await db.pickupPoint.deleteMany();
  await db.city.deleteMany();
  await db.country.deleteMany();
  await db.currency.deleteMany();
  await db.notification.deleteMany();
  await db.consent.deleteMany();
  await db.auditEvent.deleteMany();
  await db.session.deleteMany();
  await db.account.deleteMany();
  await db.user.deleteMany();
  await db.setting.deleteMany();
  await db.page.deleteMany();
}

// ===========================================================================
async function seedCurrencies() {
  // RUB-only: site is RU-locale and Far East-targeted; multi-currency removed.
  await db.currency.create({
    data: { code: "RUB", name: "Российский рубль", symbol: "₽", rateToRub: 1, sortOrder: 1 },
  });
  console.log(`  ✓ 1 валюта (RUB)`);
}

async function seedCountriesCities() {
  await db.country.create({ data: { code: "RU", name: "Россия", flag: "🇷🇺" } });

  // [slug, name, region, hasPickup, cdekCode, lat, lng, isFarEast, isPopular, population]
  // CDEK city codes verified against api.cdek.ru/v2/location/cities. Source for
  // population: Rosstat 2024. lat/lng — CDEK city centroids. The Far East cities
  // are the primary delivery zone for Voronova Agro (Primorsky/Khabarovsk/Amur).
  const cities: Array<{
    slug: string;
    name: string;
    region: string;
    hasPickup: boolean;
    cdekCode: number | null;
    lat: number;
    lng: number;
    isFarEast: boolean;
    isPopular: boolean;
    population: number;
  }> = [
    // Far East — primary delivery zone for Voronova Agro. We deliberately
    // do NOT seed non-FE cities (Moscow / SPb / Novosibirsk) — geo detection
    // is restricted to Far East only via `isFarEast: true` filter, with
    // Vladivostok as the cross-region fallback for visitors elsewhere. The
    // shop is regional and shipping outside FE is not the target audience.
    //
    // 50+ FE settlements covering all 11 ДВ-subjects (Приморье, Хабаровский,
    // Амурская, Сахалин, Камчатка, Магаданская, Чукотка, Якутия, ЕАО, Бурятия,
    // Забайкальский). lat/lng — Wikidata; CDEK codes verified against
    // api.cdek.ru/v2/location/cities. Cities without CDEK presence keep
    // `cdekCode: null` and rely on Pochta / own courier.
    //
    // Приморский край
    { slug: "vladivostok", name: "Владивосток", region: "Приморский край", hasPickup: true, cdekCode: 75, lat: 43.115, lng: 131.886, isFarEast: true, isPopular: true, population: 600871 },
    { slug: "ussuriysk", name: "Уссурийск", region: "Приморский край", hasPickup: true, cdekCode: 1106, lat: 43.797, lng: 131.951, isFarEast: true, isPopular: true, population: 173316 },
    { slug: "nakhodka", name: "Находка", region: "Приморский край", hasPickup: true, cdekCode: 73, lat: 42.819, lng: 132.893, isFarEast: true, isPopular: true, population: 144668 },
    { slug: "artyom", name: "Артём", region: "Приморский край", hasPickup: false, cdekCode: 70, lat: 43.349, lng: 132.211, isFarEast: true, isPopular: false, population: 102603 },
    { slug: "bolshoy-kamen", name: "Большой Камень", region: "Приморский край", hasPickup: false, cdekCode: 1129, lat: 43.111, lng: 132.348, isFarEast: true, isPopular: false, population: 38000 },
    { slug: "partizansk", name: "Партизанск", region: "Приморский край", hasPickup: false, cdekCode: 1130, lat: 43.139, lng: 133.130, isFarEast: true, isPopular: false, population: 36000 },
    { slug: "arseniev", name: "Арсеньев", region: "Приморский край", hasPickup: false, cdekCode: 1146, lat: 44.155, lng: 133.270, isFarEast: true, isPopular: false, population: 51000 },
    { slug: "spassk-dalniy", name: "Спасск-Дальний", region: "Приморский край", hasPickup: false, cdekCode: 1147, lat: 44.585, lng: 132.815, isFarEast: true, isPopular: false, population: 39572 },
    { slug: "dalnegorsk", name: "Дальнегорск", region: "Приморский край", hasPickup: false, cdekCode: 1131, lat: 44.553, lng: 135.583, isFarEast: true, isPopular: false, population: 34000 },
    { slug: "dalnerechensk", name: "Дальнереченск", region: "Приморский край", hasPickup: false, cdekCode: 1145, lat: 45.927, lng: 133.731, isFarEast: true, isPopular: false, population: 24000 },
    { slug: "kavalerovo", name: "Кавалерово", region: "Приморский край", hasPickup: false, cdekCode: null, lat: 44.273, lng: 135.063, isFarEast: true, isPopular: false, population: 14000 },
    { slug: "lesozavodsk", name: "Лесозаводск", region: "Приморский край", hasPickup: false, cdekCode: null, lat: 45.466, lng: 133.398, isFarEast: true, isPopular: false, population: 35000 },
    { slug: "luchegorsk", name: "Лучегорск", region: "Приморский край", hasPickup: true, cdekCode: 1148, lat: 46.452, lng: 134.275, isFarEast: true, isPopular: false, population: 18000 },

    // Хабаровский край
    { slug: "khabarovsk", name: "Хабаровск", region: "Хабаровский край", hasPickup: true, cdekCode: 8, lat: 48.480, lng: 135.084, isFarEast: true, isPopular: true, population: 610305 },
    { slug: "komsomolsk-na-amure", name: "Комсомольск-на-Амуре", region: "Хабаровский край", hasPickup: false, cdekCode: 9, lat: 50.549, lng: 137.007, isFarEast: true, isPopular: true, population: 235000 },
    { slug: "amursk", name: "Амурск", region: "Хабаровский край", hasPickup: false, cdekCode: 1219, lat: 50.235, lng: 136.886, isFarEast: true, isPopular: false, population: 38000 },
    { slug: "sovetskaya-gavan", name: "Советская Гавань", region: "Хабаровский край", hasPickup: false, cdekCode: 1226, lat: 48.973, lng: 140.290, isFarEast: true, isPopular: false, population: 24000 },
    { slug: "nikolaevsk-na-amure", name: "Николаевск-на-Амуре", region: "Хабаровский край", hasPickup: false, cdekCode: 1234, lat: 53.140, lng: 140.726, isFarEast: true, isPopular: false, population: 18000 },
    { slug: "vanino", name: "Ванино", region: "Хабаровский край", hasPickup: false, cdekCode: null, lat: 49.087, lng: 140.247, isFarEast: true, isPopular: false, population: 16000 },
    { slug: "bikin", name: "Бикин", region: "Хабаровский край", hasPickup: false, cdekCode: 1149, lat: 46.819, lng: 134.260, isFarEast: true, isPopular: false, population: 16000 },
    { slug: "vyazemsky", name: "Вяземский", region: "Хабаровский край", hasPickup: false, cdekCode: null, lat: 47.534, lng: 134.755, isFarEast: true, isPopular: false, population: 13000 },
    { slug: "chegdomyn", name: "Чегдомын", region: "Хабаровский край", hasPickup: false, cdekCode: null, lat: 51.116, lng: 132.821, isFarEast: true, isPopular: false, population: 12000 },

    // Амурская область
    { slug: "blagoveshchensk", name: "Благовещенск", region: "Амурская область", hasPickup: false, cdekCode: 6, lat: 50.290, lng: 127.527, isFarEast: true, isPopular: true, population: 224000 },
    { slug: "svobodny", name: "Свободный", region: "Амурская область", hasPickup: false, cdekCode: 1071, lat: 51.385, lng: 128.131, isFarEast: true, isPopular: false, population: 53000 },
    { slug: "belogorsk-amur", name: "Белогорск", region: "Амурская область", hasPickup: false, cdekCode: 1072, lat: 50.917, lng: 128.476, isFarEast: true, isPopular: false, population: 65000 },
    { slug: "tynda", name: "Тында", region: "Амурская область", hasPickup: false, cdekCode: 1073, lat: 55.156, lng: 124.738, isFarEast: true, isPopular: false, population: 32000 },
    { slug: "zeya", name: "Зея", region: "Амурская область", hasPickup: false, cdekCode: 1074, lat: 53.737, lng: 127.250, isFarEast: true, isPopular: false, population: 23000 },
    { slug: "raichikhinsk", name: "Райчихинск", region: "Амурская область", hasPickup: false, cdekCode: null, lat: 49.785, lng: 129.405, isFarEast: true, isPopular: false, population: 19000 },

    // ЕАО
    { slug: "birobidzhan", name: "Биробиджан", region: "Еврейская АО", hasPickup: false, cdekCode: 432, lat: 48.795, lng: 132.924, isFarEast: true, isPopular: true, population: 70000 },
    { slug: "obluchye", name: "Облучье", region: "Еврейская АО", hasPickup: false, cdekCode: null, lat: 49.022, lng: 131.045, isFarEast: true, isPopular: false, population: 9000 },

    // Сахалинская область
    { slug: "yuzhno-sakhalinsk", name: "Южно-Сахалинск", region: "Сахалинская область", hasPickup: false, cdekCode: 76, lat: 46.959, lng: 142.738, isFarEast: true, isPopular: true, population: 200000 },
    { slug: "kholmsk", name: "Холмск", region: "Сахалинская область", hasPickup: false, cdekCode: null, lat: 47.041, lng: 142.043, isFarEast: true, isPopular: false, population: 27000 },
    { slug: "korsakov", name: "Корсаков", region: "Сахалинская область", hasPickup: false, cdekCode: null, lat: 46.633, lng: 142.778, isFarEast: true, isPopular: false, population: 32000 },
    { slug: "nevelsk", name: "Невельск", region: "Сахалинская область", hasPickup: false, cdekCode: null, lat: 46.658, lng: 141.864, isFarEast: true, isPopular: false, population: 9000 },
    { slug: "poronaysk", name: "Поронайск", region: "Сахалинская область", hasPickup: false, cdekCode: null, lat: 49.226, lng: 143.094, isFarEast: true, isPopular: false, population: 14000 },
    { slug: "okha", name: "Оха", region: "Сахалинская область", hasPickup: false, cdekCode: null, lat: 53.589, lng: 142.946, isFarEast: true, isPopular: false, population: 21000 },
    { slug: "kurilsk", name: "Курильск", region: "Сахалинская область", hasPickup: false, cdekCode: null, lat: 45.213, lng: 147.890, isFarEast: true, isPopular: false, population: 1700 },

    // Камчатский край
    { slug: "petropavlovsk-kamchatskiy", name: "Петропавловск-Камчатский", region: "Камчатский край", hasPickup: false, cdekCode: 305, lat: 53.024, lng: 158.643, isFarEast: true, isPopular: true, population: 165000 },
    { slug: "elizovo", name: "Елизово", region: "Камчатский край", hasPickup: false, cdekCode: null, lat: 53.184, lng: 158.391, isFarEast: true, isPopular: false, population: 38000 },
    { slug: "vilyuchinsk", name: "Вилючинск", region: "Камчатский край", hasPickup: false, cdekCode: null, lat: 52.927, lng: 158.402, isFarEast: true, isPopular: false, population: 22000 },
    { slug: "ust-kamchatsk", name: "Усть-Камчатск", region: "Камчатский край", hasPickup: false, cdekCode: null, lat: 56.232, lng: 162.526, isFarEast: true, isPopular: false, population: 4000 },

    // Магаданская область
    { slug: "magadan", name: "Магадан", region: "Магаданская область", hasPickup: false, cdekCode: 281, lat: 59.564, lng: 150.808, isFarEast: true, isPopular: true, population: 91000 },
    { slug: "susuman", name: "Сусуман", region: "Магаданская область", hasPickup: false, cdekCode: null, lat: 62.778, lng: 148.151, isFarEast: true, isPopular: false, population: 4500 },

    // Чукотский АО
    { slug: "anadyr", name: "Анадырь", region: "Чукотский АО", hasPickup: false, cdekCode: 1183, lat: 64.733, lng: 177.504, isFarEast: true, isPopular: false, population: 13000 },
    { slug: "pevek", name: "Певек", region: "Чукотский АО", hasPickup: false, cdekCode: null, lat: 69.700, lng: 170.310, isFarEast: true, isPopular: false, population: 4500 },
    { slug: "bilibino", name: "Билибино", region: "Чукотский АО", hasPickup: false, cdekCode: null, lat: 68.052, lng: 166.443, isFarEast: true, isPopular: false, population: 5500 },

    // Республика Саха (Якутия)
    { slug: "yakutsk", name: "Якутск", region: "Республика Саха (Якутия)", hasPickup: false, cdekCode: 463, lat: 62.028, lng: 129.732, isFarEast: true, isPopular: true, population: 360000 },
    { slug: "neryungri", name: "Нерюнгри", region: "Республика Саха (Якутия)", hasPickup: false, cdekCode: 1115, lat: 56.659, lng: 124.717, isFarEast: true, isPopular: false, population: 56000 },
    { slug: "mirny-yakutia", name: "Мирный", region: "Республика Саха (Якутия)", hasPickup: false, cdekCode: 1116, lat: 62.535, lng: 113.973, isFarEast: true, isPopular: false, population: 35000 },
    { slug: "lensk", name: "Ленск", region: "Республика Саха (Якутия)", hasPickup: false, cdekCode: null, lat: 60.731, lng: 114.880, isFarEast: true, isPopular: false, population: 23000 },
    { slug: "aldan", name: "Алдан", region: "Республика Саха (Якутия)", hasPickup: false, cdekCode: null, lat: 58.610, lng: 125.371, isFarEast: true, isPopular: false, population: 19000 },
    { slug: "vilyuysk", name: "Вилюйск", region: "Республика Саха (Якутия)", hasPickup: false, cdekCode: null, lat: 63.751, lng: 121.629, isFarEast: true, isPopular: false, population: 11000 },

    // Республика Бурятия (входит в ДВФО с 2018)
    { slug: "ulan-ude", name: "Улан-Удэ", region: "Республика Бурятия", hasPickup: false, cdekCode: 53, lat: 51.834, lng: 107.584, isFarEast: true, isPopular: true, population: 437000 },
    { slug: "severobaikalsk", name: "Северобайкальск", region: "Республика Бурятия", hasPickup: false, cdekCode: null, lat: 55.638, lng: 109.337, isFarEast: true, isPopular: false, population: 23000 },

    // Забайкальский край (входит в ДВФО с 2018)
    { slug: "chita", name: "Чита", region: "Забайкальский край", hasPickup: false, cdekCode: 1009, lat: 52.034, lng: 113.499, isFarEast: true, isPopular: true, population: 339000 },
    { slug: "krasnokamensk", name: "Краснокаменск", region: "Забайкальский край", hasPickup: false, cdekCode: null, lat: 50.097, lng: 118.039, isFarEast: true, isPopular: false, population: 50000 },
    { slug: "borzya", name: "Борзя", region: "Забайкальский край", hasPickup: false, cdekCode: null, lat: 50.388, lng: 116.515, isFarEast: true, isPopular: false, population: 27000 },
  ];

  const cityRecords = await Promise.all(
    cities.map((c) =>
      db.city.create({
        data: {
          slug: c.slug,
          name: c.name,
          countryCode: "RU",
          region: c.region,
          hasPickup: c.hasPickup,
          cdekCode: c.cdekCode,
          lat: c.lat,
          lng: c.lng,
          isFarEast: c.isFarEast,
          isPopular: c.isPopular,
          population: c.population,
        },
      })
    )
  );

  // Пункты самовывоза по ДВ
  const findCity = (name: string) => cityRecords.find((c) => c.name === name)!;
  await db.pickupPoint.createMany({
    data: [
      {
        cityId: findCity("Владивосток").id,
        address: "ул. Светланская, 83, Владивосток (главный офис и склад)",
        schedule: "Пн-Пт 9:00-19:00, Сб 10:00-16:00",
        phone: "+7 (423) 200-30-40",
        latitude: 43.115,
        longitude: 131.886,
      },
      {
        cityId: findCity("Владивосток").id,
        address: "ул. Народный проспект, 11А, Владивосток",
        schedule: "Пн-Сб 9:00-20:00",
        phone: "+7 (423) 200-30-41",
        latitude: 43.181,
        longitude: 131.911,
      },
      {
        cityId: findCity("Уссурийск").id,
        address: "ул. Некрасова, 47, Уссурийск",
        schedule: "Пн-Пт 9:00-18:00",
        phone: "+7 (4234) 35-12-00",
        latitude: 43.7974,
        longitude: 131.9514,
      },
      {
        cityId: findCity("Находка").id,
        address: "Находкинский проспект, 18, Находка",
        schedule: "Пн-Пт 9:00-18:00",
        phone: "+7 (4236) 65-40-22",
        latitude: 42.8284,
        longitude: 132.8904,
      },
      {
        cityId: findCity("Лучегорск").id,
        address: "ул. Энтузиастов, 4, пос. Лучегорск (юр. адрес ИП)",
        schedule: "Пн-Пт 10:00-18:00",
        phone: "+7 (42357) 33-2-15",
        latitude: 46.4892,
        longitude: 134.2939,
      },
      {
        cityId: findCity("Хабаровск").id,
        address: "ул. Карла Маркса, 96, Хабаровск (ПВЗ-партнёр)",
        schedule: "Пн-Сб 10:00-19:00",
        phone: "+7 (4212) 75-40-22",
        latitude: 48.4827,
        longitude: 135.0838,
      },
    ],
  });

  console.log(`  ✓ 1 страна, ${cityRecords.length} городов, 6 пунктов самовывоза`);
}

async function seedBrands() {
  const brands = [
    { name: "Husqvarna", country: "Швеция", description: "Премиальная садовая и силовая техника" },
    { name: "Stihl", country: "Германия", description: "Профессиональные бензопилы и мотокосы" },
    { name: "Makita", country: "Япония", description: "Электроинструмент мирового уровня" },
    { name: "Patriot", country: "США/Россия", description: "Доступная садовая техника" },
    { name: "Champion", country: "США", description: "Бензиновая техника для сада" },
    { name: "Калибр", country: "Россия", description: "Российский электроинструмент" },
    { name: "Carver", country: "Россия", description: "Бюджетная техника для дачи" },
    { name: "Daewoo Power Products", country: "Корея", description: "Корейская садовая техника" },
    { name: "Hyundai", country: "Корея", description: "Бензо- и электроинструмент" },
    { name: "Кратон", country: "Россия", description: "Профессиональный инструмент" },
    { name: "Greenworks", country: "США", description: "Аккумуляторная садовая техника" },
    { name: "Echo", country: "Япония", description: "Профессиональная мотокосы и опрыскиватели" },
    { name: "Fiskars", country: "Финляндия", description: "Премиум ручной инструмент" },
    { name: "Truper", country: "Мексика", description: "Качественный ручной инструмент" },
    { name: "Зубр", country: "Россия", description: "Российский профессиональный инструмент" },
  ];
  const records = await Promise.all(
    brands.map((b) =>
      db.brand.create({ data: { ...b, slug: slug(b.name) } })
    )
  );
  console.log(`  ✓ ${records.length} брендов`);
  return records;
}

async function seedCategories() {
  // Дерево: root → подкатегории
  const tree: Array<{
    name: string;
    description: string;
    children: Array<{ name: string; description?: string }>;
  }> = [
    {
      name: "Силовая техника",
      description: "Мотоблоки, культиваторы, бензопилы, мотокосы и генераторы для участка",
      children: [
        { name: "Мотоблоки", description: "Бензиновые и дизельные мотоблоки" },
        { name: "Культиваторы", description: "Электрические и бензиновые культиваторы" },
        { name: "Бензопилы" },
        { name: "Мотокосы и триммеры" },
        { name: "Генераторы" },
        { name: "Снегоуборщики" },
      ],
    },
    {
      name: "Садовый инструмент",
      description: "Ручной инвентарь для сада и огорода",
      children: [
        { name: "Лопаты и вилы" },
        { name: "Грабли и тяпки" },
        { name: "Секаторы и сучкорезы" },
        { name: "Газонокосилки" },
        { name: "Пилы и ножовки" },
        { name: "Топоры и колуны" },
      ],
    },
    {
      name: "Электроинструмент",
      description: "Дрели, шуруповёрты, болгарки и другая электротехника для дачи",
      children: [
        { name: "Дрели и перфораторы" },
        { name: "Шуруповёрты" },
        { name: "Болгарки (УШМ)" },
        { name: "Лобзики" },
        { name: "Сабельные пилы" },
      ],
    },
    {
      name: "Полив и насосы",
      description: "Системы орошения, насосы, шланги и распылители",
      children: [
        { name: "Насосы" },
        { name: "Шланги поливочные" },
        { name: "Распылители" },
        { name: "Капельный полив" },
      ],
    },
    {
      name: "Удобрения и СЗР",
      description: "Удобрения, средства защиты растений, биопрепараты",
      children: [
        { name: "Минеральные удобрения" },
        { name: "Органические удобрения" },
        { name: "Средства от вредителей" },
        { name: "Стимуляторы роста" },
      ],
    },
    {
      name: "Семена и саженцы",
      description: "Семена овощей, цветов и саженцы для приусадебного участка",
      children: [
        { name: "Семена овощей" },
        { name: "Семена цветов" },
        { name: "Газонные смеси" },
      ],
    },
    {
      name: "Теплицы и парники",
      description: "Теплицы из поликарбоната, плёночные парники, дуги и плёнки",
      children: [
        { name: "Теплицы из поликарбоната" },
        { name: "Парники" },
        { name: "Дуги и укрывной материал" },
      ],
    },
    {
      name: "Сварка и крепёж",
      description: "Сварочные аппараты, электроды, крепёж",
      children: [
        { name: "Сварочные аппараты" },
        { name: "Электроды и проволока" },
        { name: "Крепёж" },
      ],
    },
    {
      name: "СИЗ и спецодежда",
      description: "Перчатки, очки, респираторы, рабочая обувь и одежда",
      children: [
        { name: "Перчатки" },
        { name: "Очки и щитки" },
        { name: "Респираторы" },
        { name: "Рабочая одежда" },
      ],
    },
    {
      name: "Хранение и тара",
      description: "Канистры, баки, ёмкости для воды и ГСМ",
      children: [
        { name: "Канистры" },
        { name: "Баки для воды" },
        { name: "Ёмкости и контейнеры" },
      ],
    },
  ];

  // Карта обложек для root-категорий (фоны карточек на главной)
  const ROOT_COVERS: Record<string, string> = {
    // High-resolution category covers under public/categories/ — uploaded
    // manually 2026-05-04. Categories without a custom cover fall back to
    // the older /products/* placeholder so the catalog grid stays uniform.
    "Силовая техника": "/categories/motoblock.png",
    "Садовый инструмент": "/categories/lopata.png",
    "Электроинструмент": "/categories/drel.png",
    "Полив и насосы": "/categories/nasos.png",
    "Удобрения и СЗР": "/categories/udobreniya.png",
    "Семена и саженцы": "/categories/semena_ovoschi.png",
    "Теплицы и парники": "/categories/teplitsa.png",
    "Сварка и крепёж": "/categories/svarka.png",
    "СИЗ и спецодежда": "/categories/spetsodezhda.png",
    "Хранение и тара": "/products/bak.jpg",
  };

  let total = 0;
  const flatBySlug: Record<string, { id: string; name: string }> = {};
  let order = 0;
  for (const root of tree) {
    const rootRec = await db.category.create({
      data: {
        name: root.name,
        slug: slug(root.name),
        description: root.description,
        imageUrl: ROOT_COVERS[root.name] ?? null,
        sortOrder: order++,
        metaTitle: `${root.name} — купить с доставкой по Дальнему Востоку | Воронцова Агро`,
        metaDescription: root.description,
      },
    });
    flatBySlug[rootRec.slug] = rootRec;
    total++;
    let childOrder = 0;
    for (const child of root.children) {
      const childRec = await db.category.create({
        data: {
          name: child.name,
          slug: slug(child.name),
          description: child.description,
          parentId: rootRec.id,
          sortOrder: childOrder++,
          metaTitle: `${child.name} | Воронцова Агро`,
        },
      });
      flatBySlug[childRec.slug] = childRec;
      total++;
    }
  }
  console.log(`  ✓ ${total} категорий (${tree.length} root + подкатегории)`);
  return flatBySlug;
}

async function seedProducts(
  cats: Record<string, { id: string; name: string }>,
  brands: Awaited<ReturnType<typeof seedBrands>>
) {
  const brandByName: Record<string, string> = {};
  for (const b of brands) brandByName[b.name] = b.id;

  // Утилита: подобрать SKU и слаг
  let i = 0;
  const products: Array<Parameters<typeof db.product.create>[0]["data"]> = [];

  // ───── Мотоблоки ─────
  const motobloks = cats["motobloki"];
  products.push(
    {
      name: "Мотоблок бензиновый Patriot Boston 9DE",
      slug: slug("Мотоблок Patriot Boston 9DE") + "-" + ++i,
      sku: nextSku("MB"),
      categoryId: motobloks.id,
      brandId: brandByName["Patriot"],
      shortDesc: "Мощный мотоблок 9 л.с. с дизельным двигателем и электростартером",
      description:
        "Дизельный мотоблок Patriot Boston 9DE — надёжная техника для обработки участков от 10 соток. Электростартер, 6 передач (4 вперёд, 2 назад), пневматические колёса 5.00-12. Совместим с навесным оборудованием: плуг, окучник, тележка.",
      basePrice: rub(89_990),
      comparePrice: rub(99_990),
      isHit: true,
      isFeatured: true,
      weightGrams: 175_000,
      warranty: "24 месяца",
      countryOfOrigin: "Россия",
    },
    {
      name: "Мотоблок Carver MT-700S",
      slug: slug("Мотоблок Carver MT-700S") + "-" + ++i,
      sku: nextSku("MB"),
      categoryId: motobloks.id,
      brandId: brandByName["Carver"],
      shortDesc: "Универсальный бензиновый мотоблок 7 л.с. для дачи",
      description:
        "Бензиновый двигатель 7 л.с., шестерёнчатый редуктор, ширина обработки 80–105 см. Подходит для участков 6–10 соток.",
      basePrice: rub(42_490),
      isNew: true,
      weightGrams: 95_000,
      warranty: "12 месяцев",
      countryOfOrigin: "Россия",
    },
    {
      name: "Мотоблок Husqvarna TF 545P",
      slug: slug("Мотоблок Husqvarna TF 545P") + "-" + ++i,
      sku: nextSku("MB"),
      categoryId: motobloks.id,
      brandId: brandByName["Husqvarna"],
      shortDesc: "Премиальный мотоблок с двигателем Honda GCV160",
      description:
        "Профессиональный мотоблок с двигателем Honda 4.4 кВт. Ширина культивации 85 см, 6 фрез. Эргономичные регулируемые рукоятки.",
      basePrice: rub(112_900),
      isFeatured: true,
      weightGrams: 78_000,
      warranty: "24 месяца",
      countryOfOrigin: "Швеция",
    }
  );

  // ───── Культиваторы ─────
  const cultiv = cats["kultivatory"];
  products.push(
    {
      name: "Культиватор электрический Hyundai T 2000E",
      slug: slug("Культиватор Hyundai T 2000E") + "-" + ++i,
      sku: nextSku("KL"),
      categoryId: cultiv.id,
      brandId: brandByName["Hyundai"],
      shortDesc: "Электрический культиватор 2 кВт, ширина 45 см",
      description:
        "Электрокультиватор для приусадебных участков до 6 соток. 4 фрезы, лёгкий и манёвренный. Не требует ГСМ — идеален для теплиц.",
      basePrice: rub(15_990),
      comparePrice: rub(18_500),
      isHit: true,
      weightGrams: 23_000,
      warranty: "12 месяцев",
      countryOfOrigin: "Корея",
    },
    {
      name: "Культиватор бензиновый Daewoo DAT 5055R",
      slug: slug("Культиватор Daewoo DAT 5055R") + "-" + ++i,
      sku: nextSku("KL"),
      categoryId: cultiv.id,
      brandId: brandByName["Daewoo Power Products"],
      shortDesc: "Бензиновый культиватор 5.5 л.с., ширина 55 см",
      description:
        "Бензиновый двигатель 4-тактный, объём 196 куб.см. Регулируемая ширина обработки 38–55 см. 6 фрез из закалённой стали.",
      basePrice: rub(32_990),
      weightGrams: 41_000,
      warranty: "24 месяца",
      countryOfOrigin: "Корея",
    },
    {
      name: "Культиватор Champion BC4322",
      slug: slug("Культиватор Champion BC4322") + "-" + ++i,
      sku: nextSku("KL"),
      categoryId: cultiv.id,
      brandId: brandByName["Champion"],
      shortDesc: "Лёгкий бензиновый культиватор 1.4 л.с.",
      description: "Компактный культиватор для теплиц и грядок. Двигатель 4-тактный, бак 0.65 л.",
      basePrice: rub(19_990),
      isNew: true,
      weightGrams: 14_000,
      warranty: "24 месяца",
      countryOfOrigin: "США",
    }
  );

  // ───── Бензопилы ─────
  const chains = cats["benzopily"];
  products.push(
    {
      name: "Бензопила Stihl MS 180",
      slug: slug("Бензопила Stihl MS 180") + "-" + ++i,
      sku: nextSku("BP"),
      categoryId: chains.id,
      brandId: brandByName["Stihl"],
      shortDesc: "Лёгкая бытовая бензопила, шина 35 см",
      description:
        "Бензопила Stihl MS 180 — эталон бытовой пилы. Двигатель 1.5 кВт, цепь 3/8\", антивибрационная система Quick Stop.",
      basePrice: rub(29_900),
      isHit: true,
      isFeatured: true,
      weightGrams: 4_400,
      warranty: "24 месяца",
      countryOfOrigin: "Германия",
    },
    {
      name: "Бензопила Husqvarna 135",
      slug: slug("Бензопила Husqvarna 135") + "-" + ++i,
      sku: nextSku("BP"),
      categoryId: chains.id,
      brandId: brandByName["Husqvarna"],
      shortDesc: "Универсальная бензопила X-Torq, шина 35 см",
      description:
        "Бензопила Husqvarna 135 — двигатель X-Torq снижает расход на 20%. Лёгкий запуск Smart Start.",
      basePrice: rub(31_900),
      weightGrams: 4_700,
      warranty: "24 месяца",
      countryOfOrigin: "Швеция",
    },
    {
      name: "Бензопила Echo CS-353ES-12",
      slug: slug("Бензопила Echo CS-353ES-12") + "-" + ++i,
      sku: nextSku("BP"),
      categoryId: chains.id,
      brandId: brandByName["Echo"],
      shortDesc: "Профессиональная бензопила с шиной 30 см",
      description: "Японское качество, быстрый запуск, низкий расход топлива. Для садоводов и заготовителей дров.",
      basePrice: rub(46_500),
      weightGrams: 3_900,
      warranty: "36 месяцев",
      countryOfOrigin: "Япония",
    },
    {
      name: "Бензопила Patriot PT 4520",
      slug: slug("Бензопила Patriot PT 4520") + "-" + ++i,
      sku: nextSku("BP"),
      categoryId: chains.id,
      brandId: brandByName["Patriot"],
      shortDesc: "Бытовая бензопила 2.5 л.с., шина 45 см",
      description: "Бюджетная бензопила для дачи. Объём двигателя 45 куб.см, цепь Oregon.",
      basePrice: rub(11_990),
      comparePrice: rub(14_500),
      weightGrams: 5_500,
      warranty: "12 месяцев",
      countryOfOrigin: "Россия",
    }
  );

  // ───── Мотокосы и триммеры ─────
  const motocos = cats["motokosy-i-trimmery"];
  products.push(
    {
      name: "Мотокоса Stihl FS 55",
      slug: slug("Мотокоса Stihl FS 55") + "-" + ++i,
      sku: nextSku("MK"),
      categoryId: motocos.id,
      brandId: brandByName["Stihl"],
      shortDesc: "Профессиональная бензиновая мотокоса 1 л.с.",
      description: "Двигатель 2-MIX, низкий расход топлива, насадка-леска и нож в комплекте.",
      basePrice: rub(28_900),
      isFeatured: true,
      weightGrams: 5_100,
      warranty: "24 месяца",
      countryOfOrigin: "Германия",
    },
    {
      name: "Триммер электрический Makita UR3501",
      slug: slug("Триммер Makita UR3501") + "-" + ++i,
      sku: nextSku("MK"),
      categoryId: motocos.id,
      brandId: brandByName["Makita"],
      shortDesc: "Электротриммер 1000 Вт, ширина скашивания 35 см",
      description: "Лёгкий электрический триммер для дачи. Леска 1.6 мм, складная штанга.",
      basePrice: rub(8_990),
      weightGrams: 4_500,
      warranty: "24 месяца",
      countryOfOrigin: "Япония",
    },
    {
      name: "Мотокоса Husqvarna 128R",
      slug: slug("Мотокоса Husqvarna 128R") + "-" + ++i,
      sku: nextSku("MK"),
      categoryId: motocos.id,
      brandId: brandByName["Husqvarna"],
      shortDesc: "Универсальная бензокоса 1.1 кВт",
      description: "Бензокоса Husqvarna 128R с системой Smart Start и виброгашением. В комплекте леска и нож.",
      basePrice: rub(24_500),
      isHit: true,
      weightGrams: 5_000,
      warranty: "24 месяца",
      countryOfOrigin: "Швеция",
    }
  );

  // ───── Генераторы ─────
  const gens = cats["generatory"];
  products.push(
    {
      name: "Генератор бензиновый Patriot GP 3810LE",
      slug: slug("Генератор Patriot GP 3810LE") + "-" + ++i,
      sku: nextSku("GN"),
      categoryId: gens.id,
      brandId: brandByName["Patriot"],
      shortDesc: "Бензогенератор 3.0/3.3 кВт с электростартером",
      description: "Однофазный генератор для дачи и резервного питания. Бак 15 л, время работы 11 часов.",
      basePrice: rub(34_500),
      isHit: true,
      weightGrams: 53_000,
      warranty: "24 месяца",
      countryOfOrigin: "Россия",
    },
    {
      name: "Инверторный генератор Hyundai HHY 3050Si",
      slug: slug("Генератор Hyundai HHY 3050Si") + "-" + ++i,
      sku: nextSku("GN"),
      categoryId: gens.id,
      brandId: brandByName["Hyundai"],
      shortDesc: "Инверторный бензогенератор 3 кВт, тихий",
      description: "Инверторная технология обеспечивает чистый ток для электроники. Уровень шума 58 дБ.",
      basePrice: rub(56_900),
      isNew: true,
      isFeatured: true,
      weightGrams: 30_000,
      warranty: "24 месяца",
      countryOfOrigin: "Корея",
    }
  );

  // ───── Снегоуборщики ─────
  const snow = cats["snegouborschiki"];
  products.push(
    {
      name: "Снегоуборщик бензиновый Champion ST556",
      slug: slug("Снегоуборщик Champion ST556") + "-" + ++i,
      sku: nextSku("SN"),
      categoryId: snow.id,
      brandId: brandByName["Champion"],
      shortDesc: "Двухступенчатый снегоуборщик, ширина 56 см",
      description: "Двигатель 5.5 л.с., 5 передач вперёд, 2 назад. Подсветка LED, регулируемый дефлектор.",
      basePrice: rub(48_900),
      weightGrams: 73_000,
      warranty: "24 месяца",
      countryOfOrigin: "США",
    }
  );

  // ───── Лопаты и вилы ─────
  const shovels = cats["lopaty-i-vily"];
  products.push(
    {
      name: "Лопата штыковая Fiskars Solid",
      slug: slug("Лопата Fiskars Solid") + "-" + ++i,
      sku: nextSku("LP"),
      categoryId: shovels.id,
      brandId: brandByName["Fiskars"],
      shortDesc: "Штыковая лопата с эргономичной ручкой",
      description: "Кованое лезвие из закалённой стали с антикоррозийным покрытием. Стеклопластиковый черенок.",
      basePrice: rub(2_490),
      isHit: true,
      weightGrams: 1_900,
      warranty: "12 месяцев",
      countryOfOrigin: "Финляндия",
    },
    {
      name: "Вилы садовые Truper",
      slug: slug("Вилы Truper садовые") + "-" + ++i,
      sku: nextSku("LP"),
      categoryId: shovels.id,
      brandId: brandByName["Truper"],
      shortDesc: "4-зубые вилы для перекопки",
      description: "Кованые зубья, деревянный черенок 130 см.",
      basePrice: rub(1_390),
      weightGrams: 2_100,
      warranty: "6 месяцев",
      countryOfOrigin: "Мексика",
    },
    {
      name: "Лопата совковая Зубр Эксперт",
      slug: slug("Лопата Зубр Эксперт совковая") + "-" + ++i,
      sku: nextSku("LP"),
      categoryId: shovels.id,
      brandId: brandByName["Зубр"],
      shortDesc: "Совковая лопата с черенком",
      description: "Стальное лезвие с порошковым покрытием, деревянный черенок.",
      basePrice: rub(890),
      weightGrams: 1_800,
      countryOfOrigin: "Россия",
    }
  );

  // ───── Грабли и тяпки ─────
  const rakes = cats["grabli-i-tyapki"];
  products.push(
    {
      name: "Грабли веерные Fiskars QuikFit",
      slug: slug("Грабли Fiskars QuikFit") + "-" + ++i,
      sku: nextSku("GR"),
      categoryId: rakes.id,
      brandId: brandByName["Fiskars"],
      shortDesc: "Регулируемые веерные грабли",
      description: "Ширина регулируется 30–43 см, телескопическая ручка. Оцинкованная сталь.",
      basePrice: rub(2_990),
      isFeatured: true,
      weightGrams: 800,
      countryOfOrigin: "Финляндия",
    },
    {
      name: "Тяпка-плоскорез Зубр",
      slug: slug("Тяпка плоскорез Зубр") + "-" + ++i,
      sku: nextSku("GR"),
      categoryId: rakes.id,
      brandId: brandByName["Зубр"],
      shortDesc: "Универсальная тяпка с черенком",
      description: "Закалённая сталь, лакированный деревянный черенок 120 см.",
      basePrice: rub(490),
      weightGrams: 700,
      countryOfOrigin: "Россия",
    },
    {
      name: "Грабли прямые 14-зубые Truper",
      slug: slug("Грабли Truper 14 зубьев") + "-" + ++i,
      sku: nextSku("GR"),
      categoryId: rakes.id,
      brandId: brandByName["Truper"],
      shortDesc: "Стальные прямые грабли",
      description: "Кованая сталь, 14 зубьев, деревянный черенок 130 см.",
      basePrice: rub(890),
      weightGrams: 1_500,
      countryOfOrigin: "Мексика",
    }
  );

  // ───── Секаторы и сучкорезы ─────
  const secs = cats["sekatory-i-suchkorezy"];
  products.push(
    {
      name: "Секатор Fiskars PowerGear X PX94",
      slug: slug("Секатор Fiskars PowerGear PX94") + "-" + ++i,
      sku: nextSku("SK"),
      categoryId: secs.id,
      brandId: brandByName["Fiskars"],
      shortDesc: "Секатор с механизмом PowerGear, до 26 мм",
      description:
        "Шестерёнчатый механизм втрое снижает усилие. Тефлоновое покрытие лезвий. Эргономичные ручки.",
      basePrice: rub(3_990),
      isHit: true,
      isFeatured: true,
      weightGrams: 280,
      warranty: "12 месяцев",
      countryOfOrigin: "Финляндия",
    },
    {
      name: "Сучкорез Husqvarna P 350-72",
      slug: slug("Сучкорез Husqvarna P 350-72") + "-" + ++i,
      sku: nextSku("SK"),
      categoryId: secs.id,
      brandId: brandByName["Husqvarna"],
      shortDesc: "Сучкорез с телескопическими ручками 72 см",
      description: "Закалённая нержавеющая сталь, ручки до 72 см, режет до 50 мм.",
      basePrice: rub(5_500),
      weightGrams: 1_200,
      countryOfOrigin: "Швеция",
    },
    {
      name: "Секатор Зубр Профи М-220",
      slug: slug("Секатор Зубр Профи М-220") + "-" + ++i,
      sku: nextSku("SK"),
      categoryId: secs.id,
      brandId: brandByName["Зубр"],
      shortDesc: "Профессиональный секатор, до 22 мм",
      description: "Тефлоновое покрытие лезвия, обрезиненные рукоятки.",
      basePrice: rub(890),
      weightGrams: 250,
      countryOfOrigin: "Россия",
    }
  );

  // ───── Газонокосилки ─────
  const lawn = cats["gazonokosilki"];
  products.push(
    {
      name: "Газонокосилка электрическая Makita ELM3320",
      slug: slug("Газонокосилка Makita ELM3320") + "-" + ++i,
      sku: nextSku("GZ"),
      categoryId: lawn.id,
      brandId: brandByName["Makita"],
      shortDesc: "Электрическая газонокосилка 1100 Вт, ширина 33 см",
      description: "Травосборник 35 л, регулировка высоты 5 уровней. Лёгкая и тихая.",
      basePrice: rub(13_990),
      isNew: true,
      weightGrams: 13_000,
      warranty: "24 месяца",
      countryOfOrigin: "Япония",
    },
    {
      name: "Газонокосилка бензиновая Husqvarna LC 140",
      slug: slug("Газонокосилка Husqvarna LC 140") + "-" + ++i,
      sku: nextSku("GZ"),
      categoryId: lawn.id,
      brandId: brandByName["Husqvarna"],
      shortDesc: "Бензиновая газонокосилка 2.4 л.с., ширина 40 см",
      description: "Двигатель Husqvarna Series 2, металлическая дека, 6 уровней высоты, мульчирование.",
      basePrice: rub(33_900),
      isHit: true,
      weightGrams: 26_000,
      warranty: "24 месяца",
      countryOfOrigin: "Швеция",
    },
    {
      name: "Газонокосилка аккумуляторная Greenworks G24LM33",
      slug: slug("Газонокосилка Greenworks G24LM33") + "-" + ++i,
      sku: nextSku("GZ"),
      categoryId: lawn.id,
      brandId: brandByName["Greenworks"],
      shortDesc: "Аккумуляторная газонокосилка 24В, 33 см",
      description: "Аккумуляторная газонокосилка для участков до 5 соток. Тихая, без выхлопов. Аккумулятор и зарядка в комплекте.",
      basePrice: rub(24_900),
      isFeatured: true,
      weightGrams: 13_500,
      warranty: "24 месяца",
      countryOfOrigin: "США",
    }
  );

  // ───── Пилы и ножовки ─────
  const saws = cats["pily-i-nozhovki"];
  products.push(
    {
      name: "Ножовка по дереву Fiskars SW31",
      slug: slug("Ножовка Fiskars SW31") + "-" + ++i,
      sku: nextSku("PL"),
      categoryId: saws.id,
      brandId: brandByName["Fiskars"],
      shortDesc: "Универсальная ножовка 380 мм",
      description: "Зубья закалены и заточены лазером, эргономичная ручка.",
      basePrice: rub(1_490),
      weightGrams: 350,
      countryOfOrigin: "Финляндия",
    },
    {
      name: "Пила садовая Stihl PR-22",
      slug: slug("Пила Stihl PR-22") + "-" + ++i,
      sku: nextSku("PL"),
      categoryId: saws.id,
      brandId: brandByName["Stihl"],
      shortDesc: "Складная садовая пила 22 см",
      description: "Японские зубья, складная конструкция, ремешок-фиксатор.",
      basePrice: rub(2_390),
      weightGrams: 280,
      countryOfOrigin: "Германия",
    }
  );

  // ───── Топоры и колуны ─────
  const axes = cats["topory-i-koluny"];
  products.push(
    {
      name: "Топор-колун Fiskars X25",
      slug: slug("Топор-колун Fiskars X25") + "-" + ++i,
      sku: nextSku("TP"),
      categoryId: axes.id,
      brandId: brandByName["Fiskars"],
      shortDesc: "Колун 71 см с FiberComp ручкой",
      description: "Лёгкий и сбалансированный колун для расщепления больших поленьев. Чехол в комплекте.",
      basePrice: rub(6_990),
      isFeatured: true,
      weightGrams: 2_400,
      warranty: "Пожизненная",
      countryOfOrigin: "Финляндия",
    },
    {
      name: "Топор плотницкий Truper",
      slug: slug("Топор плотницкий Truper") + "-" + ++i,
      sku: nextSku("TP"),
      categoryId: axes.id,
      brandId: brandByName["Truper"],
      shortDesc: "Кованый плотницкий топор",
      description: "Закалённое лезвие, деревянная рукоять 60 см.",
      basePrice: rub(1_290),
      weightGrams: 1_500,
      countryOfOrigin: "Мексика",
    }
  );

  // ───── Дрели и перфораторы ─────
  const drills = cats["dreli-i-perforatory"];
  products.push(
    {
      name: "Перфоратор Makita HR2470",
      slug: slug("Перфоратор Makita HR2470") + "-" + ++i,
      sku: nextSku("DR"),
      categoryId: drills.id,
      brandId: brandByName["Makita"],
      shortDesc: "Перфоратор 780 Вт, SDS-Plus, 24 мм",
      description: "Универсальный перфоратор для дома и дачи. Энергия удара 2.7 Дж, 3 режима работы.",
      basePrice: rub(11_990),
      isHit: true,
      weightGrams: 2_700,
      warranty: "36 месяцев",
      countryOfOrigin: "Япония",
    },
    {
      name: "Дрель ударная Калибр ДЭ-810ЕРУ",
      slug: slug("Дрель Калибр ДЭ-810ЕРУ") + "-" + ++i,
      sku: nextSku("DR"),
      categoryId: drills.id,
      brandId: brandByName["Калибр"],
      shortDesc: "Дрель ударная 810 Вт",
      description: "Бытовая дрель 810 Вт с реверсом и регулировкой оборотов. Патрон БЗП 13 мм.",
      basePrice: rub(3_990),
      weightGrams: 1_900,
      warranty: "24 месяца",
      countryOfOrigin: "Россия",
    },
    {
      name: "Перфоратор Hyundai H 850 Expert",
      slug: slug("Перфоратор Hyundai H 850") + "-" + ++i,
      sku: nextSku("DR"),
      categoryId: drills.id,
      brandId: brandByName["Hyundai"],
      shortDesc: "Перфоратор SDS-Plus 850 Вт, 3 Дж",
      description: "Сетевой перфоратор для бетона и кирпича, патрон SDS-Plus, 3 режима работы. В кейсе с буром.",
      basePrice: rub(6_490),
      comparePrice: rub(7_990),
      isNew: true,
      weightGrams: 3_100,
      warranty: "24 месяца",
      countryOfOrigin: "Корея",
    }
  );

  // ───── Шуруповёрты ─────
  const drivers = cats["shurupoverty"];
  products.push(
    {
      name: "Шуруповёрт аккумуляторный Makita DDF485",
      slug: slug("Шуруповёрт Makita DDF485") + "-" + ++i,
      sku: nextSku("SR"),
      categoryId: drivers.id,
      brandId: brandByName["Makita"],
      shortDesc: "Шуруповёрт 18В, 50 Нм, бесщёточный",
      description: "Бесщёточный двигатель, 2 скорости, 21 ступень крутящего момента, светодиодная подсветка.",
      basePrice: rub(14_900),
      isFeatured: true,
      weightGrams: 1_700,
      warranty: "36 месяцев",
      countryOfOrigin: "Япония",
    },
    {
      name: "Шуруповёрт Hyundai A 1402",
      slug: slug("Шуруповёрт Hyundai A 1402") + "-" + ++i,
      sku: nextSku("SR"),
      categoryId: drivers.id,
      brandId: brandByName["Hyundai"],
      shortDesc: "Аккумуляторный шуруповёрт 14.4В",
      description: "Бытовой шуруповёрт с 2 аккумуляторами и зарядкой в кейсе.",
      basePrice: rub(4_490),
      weightGrams: 1_400,
      warranty: "24 месяца",
      countryOfOrigin: "Корея",
    },
    {
      name: "Шуруповёрт Patriot BR 181Li",
      slug: slug("Шуруповёрт Patriot BR 181Li") + "-" + ++i,
      sku: nextSku("SR"),
      categoryId: drivers.id,
      brandId: brandByName["Patriot"],
      shortDesc: "Аккумуляторный шуруповёрт 18В Li-Ion",
      description: "Двухскоростной шуруповёрт с литий-ионным аккумулятором 1.5 Ач. Крутящий момент 35 Нм.",
      basePrice: rub(3_490),
      isHit: true,
      weightGrams: 1_350,
      warranty: "12 месяцев",
      countryOfOrigin: "Россия",
    },
    {
      name: "Шуруповёрт Зубр ДА-12-2-Ли КН",
      slug: slug("Шуруповёрт Зубр ДА-12-2") + "-" + ++i,
      sku: nextSku("SR"),
      categoryId: drivers.id,
      brandId: brandByName["Зубр"],
      shortDesc: "Шуруповёрт 12В, 2 АКБ в кейсе",
      description: "Литиевые аккумуляторы 1.3 Ач, патрон БЗП 10 мм, 19 ступеней крутящего момента.",
      basePrice: rub(4_990),
      comparePrice: rub(5_990),
      weightGrams: 1_500,
      warranty: "60 месяцев",
      countryOfOrigin: "Россия",
    }
  );

  // ───── Болгарки ─────
  const grinders = cats["bolgarki-ushm"];
  products.push(
    {
      name: "УШМ Makita GA9020",
      slug: slug("УШМ Makita GA9020") + "-" + ++i,
      sku: nextSku("UM"),
      categoryId: grinders.id,
      brandId: brandByName["Makita"],
      shortDesc: "Болгарка 230 мм, 2200 Вт",
      description: "Профессиональная угловая шлифмашина с антивибрационной ручкой.",
      basePrice: rub(9_900),
      weightGrams: 5_800,
      warranty: "24 месяца",
      countryOfOrigin: "Япония",
    },
    {
      name: "УШМ Калибр МШУ-125/1100",
      slug: slug("УШМ Калибр МШУ-125") + "-" + ++i,
      sku: nextSku("UM"),
      categoryId: grinders.id,
      brandId: brandByName["Калибр"],
      shortDesc: "Болгарка 125 мм, 1100 Вт",
      description: "Бытовая УШМ с защитой от перегрузки.",
      basePrice: rub(2_990),
      weightGrams: 2_300,
      warranty: "12 месяцев",
      countryOfOrigin: "Россия",
    },
    {
      name: "УШМ Hyundai G 850-125",
      slug: slug("УШМ Hyundai G 850-125") + "-" + ++i,
      sku: nextSku("UM"),
      categoryId: grinders.id,
      brandId: brandByName["Hyundai"],
      shortDesc: "Болгарка 125 мм, 850 Вт",
      description: "Угловая шлифмашина с плавным пуском и защитой от перегрузки. Поворотная задняя ручка.",
      basePrice: rub(3_490),
      isNew: true,
      weightGrams: 1_900,
      warranty: "24 месяца",
      countryOfOrigin: "Корея",
    }
  );

  // ───── Лобзики ─────
  const jigsaws = cats["lobziki"];
  products.push(
    {
      name: "Лобзик Makita 4329",
      slug: slug("Лобзик Makita 4329") + "-" + ++i,
      sku: nextSku("LB"),
      categoryId: jigsaws.id,
      brandId: brandByName["Makita"],
      shortDesc: "Электролобзик 450 Вт",
      description: "Маятниковый ход в 3 положениях, рез до 65 мм по дереву.",
      basePrice: rub(5_990),
      weightGrams: 1_800,
      warranty: "24 месяца",
      countryOfOrigin: "Япония",
    },
    {
      name: "Лобзик Patriot LS 720",
      slug: slug("Лобзик Patriot LS 720") + "-" + ++i,
      sku: nextSku("LB"),
      categoryId: jigsaws.id,
      brandId: brandByName["Patriot"],
      shortDesc: "Электролобзик 720 Вт с маятником",
      description: "Регулировка частоты ходов, маятниковый механизм 4 положения. Рез до 80 мм по дереву.",
      basePrice: rub(2_490),
      weightGrams: 2_200,
      warranty: "12 месяцев",
      countryOfOrigin: "Россия",
    },
    {
      name: "Лобзик Зубр Профессионал ЗПЛ-710",
      slug: slug("Лобзик Зубр ЗПЛ-710") + "-" + ++i,
      sku: nextSku("LB"),
      categoryId: jigsaws.id,
      brandId: brandByName["Зубр"],
      shortDesc: "Лобзик 710 Вт, лазерный указатель",
      description: "Литое основание, лазер для прямого реза, подсветка LED. Бесключевая смена пилки.",
      basePrice: rub(4_990),
      isHit: true,
      weightGrams: 2_400,
      warranty: "60 месяцев",
      countryOfOrigin: "Россия",
    }
  );

  // ───── Сабельные пилы ─────
  const recip = cats["sabelnye-pily"];
  products.push(
    {
      name: "Сабельная пила Кратон RS-1100/180",
      slug: slug("Сабельная пила Кратон RS-1100") + "-" + ++i,
      sku: nextSku("SB"),
      categoryId: recip.id,
      brandId: brandByName["Кратон"],
      shortDesc: "Сабельная пила 1100 Вт, ход 28 мм",
      description: "Удобная для распила веток и металла. Двигатель 1100 Вт.",
      basePrice: rub(7_290),
      weightGrams: 3_600,
      warranty: "24 месяца",
      countryOfOrigin: "Россия",
    },
    {
      name: "Сабельная пила Makita JR3050T",
      slug: slug("Сабельная пила Makita JR3050T") + "-" + ++i,
      sku: nextSku("SB"),
      categoryId: recip.id,
      brandId: brandByName["Makita"],
      shortDesc: "Сетевая ножовка 1010 Вт, ход 28 мм",
      description: "Профессиональная сабельная пила Makita JR3050T. Рез по дереву до 255 мм, по металлу до 130 мм.",
      basePrice: rub(13_900),
      isFeatured: true,
      weightGrams: 3_400,
      warranty: "36 месяцев",
      countryOfOrigin: "Япония",
    },
    {
      name: "Сабельная пила Patriot RS 351",
      slug: slug("Сабельная пила Patriot RS 351") + "-" + ++i,
      sku: nextSku("SB"),
      categoryId: recip.id,
      brandId: brandByName["Patriot"],
      shortDesc: "Бытовая сабельная пила 850 Вт",
      description: "Регулировка частоты, антивибрационная рукоятка. Подходит для распила веток в саду.",
      basePrice: rub(3_990),
      comparePrice: rub(4_990),
      isNew: true,
      weightGrams: 3_000,
      warranty: "12 месяцев",
      countryOfOrigin: "Россия",
    }
  );

  // ───── Насосы ─────
  const pumps = cats["nasosy"];
  products.push(
    {
      name: "Насос погружной дренажный Patriot F-400",
      slug: slug("Насос Patriot F-400") + "-" + ++i,
      sku: nextSku("NS"),
      categoryId: pumps.id,
      brandId: brandByName["Patriot"],
      shortDesc: "Дренажный насос 400 Вт, 7000 л/ч",
      description: "Для откачки чистой и слабозагрязнённой воды. Поплавковый выключатель.",
      basePrice: rub(3_290),
      isHit: true,
      weightGrams: 4_500,
      warranty: "24 месяца",
      countryOfOrigin: "Россия",
    },
    {
      name: "Насос поверхностный Hyundai HY-PR 800/45",
      slug: slug("Насос Hyundai HY-PR 800") + "-" + ++i,
      sku: nextSku("NS"),
      categoryId: pumps.id,
      brandId: brandByName["Hyundai"],
      shortDesc: "Поверхностный насос 800 Вт",
      description: "Подача 3500 л/ч, напор 45 м. Корпус из нержавеющей стали.",
      basePrice: rub(7_990),
      weightGrams: 7_000,
      warranty: "24 месяца",
      countryOfOrigin: "Корея",
    },
    {
      name: "Скважинный насос Daewoo DBP 60",
      slug: slug("Насос Daewoo DBP 60") + "-" + ++i,
      sku: nextSku("NS"),
      categoryId: pumps.id,
      brandId: brandByName["Daewoo Power Products"],
      shortDesc: "Скважинный насос 1100 Вт, напор 80 м",
      description: "Глубинный насос для скважин 4 дюйма. Производительность 4.2 м³/ч, кабель 30 м, тепловая защита.",
      basePrice: rub(14_990),
      isFeatured: true,
      weightGrams: 12_000,
      warranty: "24 месяца",
      countryOfOrigin: "Корея",
    },
    {
      name: "Насос дренажный Кратон DWP-12",
      slug: slug("Насос Кратон DWP-12") + "-" + ++i,
      sku: nextSku("NS"),
      categoryId: pumps.id,
      brandId: brandByName["Кратон"],
      shortDesc: "Дренажный насос для грязной воды 750 Вт",
      description: "Фекальный дренажный насос с измельчителем. Производительность 12 м³/ч, частицы до 35 мм.",
      basePrice: rub(5_490),
      weightGrams: 6_000,
      warranty: "12 месяцев",
      countryOfOrigin: "Россия",
    }
  );

  // ───── Шланги ─────
  const hoses = cats["shlangi-polivochnye"];
  products.push(
    {
      name: "Шланг поливочный Fiskars 25 м",
      slug: slug("Шланг Fiskars 25 м") + "-" + ++i,
      sku: nextSku("SH"),
      categoryId: hoses.id,
      brandId: brandByName["Fiskars"],
      shortDesc: "Поливочный шланг 25 м, 1/2\"",
      description: "Армированный шланг с защитой от перегибов. Морозостойкость до -20°C.",
      basePrice: rub(1_990),
      weightGrams: 2_500,
      countryOfOrigin: "Финляндия",
    },
    {
      name: "Шланг армированный «Идеал» 50 м, 3/4\"",
      slug: slug("Шланг Идеал 50м 3/4") + "-" + ++i,
      sku: nextSku("SH"),
      categoryId: hoses.id,
      shortDesc: "Трёхслойный армированный шланг",
      description: "Поливочный шланг с трёхслойной структурой и текстильной армировкой. Рабочее давление 8 бар.",
      basePrice: rub(2_790),
      isHit: true,
      weightGrams: 4_800,
      countryOfOrigin: "Россия",
    },
    {
      name: "Шланг саморастягивающийся X-Hose 30 м",
      slug: slug("Шланг X-Hose 30м") + "-" + ++i,
      sku: nextSku("SH"),
      categoryId: hoses.id,
      shortDesc: "Растягивающийся шланг с распылителем",
      description: "Лёгкий растягивающийся шланг от 10 до 30 м. В комплекте 7-режимный пистолет-распылитель.",
      basePrice: rub(1_290),
      comparePrice: rub(1_790),
      weightGrams: 1_300,
      countryOfOrigin: "Китай",
    },
    {
      name: "Комплект соединителей для шланга Зубр",
      slug: slug("Соединители Зубр для шланга") + "-" + ++i,
      sku: nextSku("SH"),
      categoryId: hoses.id,
      brandId: brandByName["Зубр"],
      shortDesc: "Набор быстросъёмных коннекторов 1/2\"",
      description: "Адаптер на кран, два коннектора, штуцер с аквастопом. Морозостойкий пластик.",
      basePrice: rub(490),
      weightGrams: 250,
      countryOfOrigin: "Россия",
    }
  );

  // ───── Распылители ─────
  const sprayers = cats["raspyliteli"];
  products.push(
    {
      name: "Опрыскиватель аккумуляторный Patriot PT-12L",
      slug: slug("Опрыскиватель Patriot PT-12L") + "-" + ++i,
      sku: nextSku("RS"),
      categoryId: sprayers.id,
      brandId: brandByName["Patriot"],
      shortDesc: "Аккумуляторный опрыскиватель 12 л",
      description: "Аккумуляторный ранцевый опрыскиватель, время работы 4-6 часов.",
      basePrice: rub(4_990),
      weightGrams: 5_500,
      warranty: "12 месяцев",
      countryOfOrigin: "Россия",
    },
    {
      name: "Опрыскиватель ручной «Жук» 8 л",
      slug: slug("Опрыскиватель Жук 8 л") + "-" + ++i,
      sku: nextSku("RS"),
      categoryId: sprayers.id,
      shortDesc: "Помповый садовый опрыскиватель 8 л",
      description: "Классический помповый опрыскиватель с плечевым ремнём. Латунный наконечник, телескопическая штанга.",
      basePrice: rub(890),
      isHit: true,
      weightGrams: 1_400,
      countryOfOrigin: "Россия",
    },
    {
      name: "Распылитель круговой Hyundai S 200",
      slug: slug("Распылитель Hyundai S 200") + "-" + ++i,
      sku: nextSku("RS"),
      categoryId: sprayers.id,
      brandId: brandByName["Hyundai"],
      shortDesc: "Импульсный круговой распылитель",
      description: "Дальность полива до 12 м, регулировка сектора 0-360°. Латунные сопла, штатив в комплекте.",
      basePrice: rub(1_490),
      weightGrams: 600,
      countryOfOrigin: "Корея",
    },
    {
      name: "Опрыскиватель бензиновый Echo MB-580",
      slug: slug("Опрыскиватель Echo MB-580") + "-" + ++i,
      sku: nextSku("RS"),
      categoryId: sprayers.id,
      brandId: brandByName["Echo"],
      shortDesc: "Бензиновый ранцевый опрыскиватель 25 л",
      description: "Профессиональный мотоопрыскиватель с двухтактным двигателем. Дальность струи до 14 м.",
      basePrice: rub(38_900),
      isFeatured: true,
      isNew: true,
      weightGrams: 11_000,
      warranty: "24 месяца",
      countryOfOrigin: "Япония",
    }
  );

  // ───── Капельный полив ─────
  const drip = cats["kapelnyy-poliv"];
  products.push(
    {
      name: "Система капельного полива на 60 растений",
      slug: slug("Капельный полив 60 растений") + "-" + ++i,
      sku: nextSku("KP"),
      categoryId: drip.id,
      shortDesc: "Готовый комплект на 60 кустов",
      description: "Магистраль 25 м, капельницы 60 шт, фитинги, фильтр. Совместима с водопроводом и баком.",
      basePrice: rub(2_490),
      isNew: true,
      weightGrams: 3_000,
      countryOfOrigin: "Россия",
    },
    {
      name: "Капельная лента «Аквадуся» 100 м",
      slug: slug("Капельная лента Аквадуся 100м") + "-" + ++i,
      sku: nextSku("KP"),
      categoryId: drip.id,
      shortDesc: "Эмиттерная лента, шаг 30 см",
      description: "Капельная лента с лабиринтными эмиттерами. Расход 1.6 л/ч, давление 0.6-1.0 атм.",
      basePrice: rub(1_190),
      weightGrams: 4_000,
      countryOfOrigin: "Россия",
    },
    {
      name: "Контроллер автоматического полива «Жук»",
      slug: slug("Контроллер полива Жук") + "-" + ++i,
      sku: nextSku("KP"),
      categoryId: drip.id,
      shortDesc: "Программируемый таймер на кран",
      description: "Электронный таймер с ЖК-дисплеем. До 16 циклов полива в сутки. Питание от 2 АА.",
      basePrice: rub(2_290),
      comparePrice: rub(2_890),
      isHit: true,
      weightGrams: 350,
      warranty: "12 месяцев",
      countryOfOrigin: "Россия",
    },
    {
      name: "Бочковой комплект капельного полива на 30 растений",
      slug: slug("Бочковой капельный полив 30") + "-" + ++i,
      sku: nextSku("KP"),
      categoryId: drip.id,
      shortDesc: "Комплект для подключения к бочке",
      description: "Самотёчный комплект для бочки от 200 л. Магистраль 15 м, капельницы 30 шт, кран и фильтр.",
      basePrice: rub(1_490),
      weightGrams: 2_000,
      countryOfOrigin: "Россия",
    }
  );

  // ───── Минеральные удобрения ─────
  const fert = cats["mineralnye-udobreniya"];
  products.push(
    {
      name: "Удобрение Азофоска (NPK 16:16:16) 5 кг",
      slug: slug("Азофоска 5 кг") + "-" + ++i,
      sku: nextSku("UD"),
      categoryId: fert.id,
      shortDesc: "Универсальное минеральное удобрение",
      description: "Сбалансированное NPK для всех культур. Расход 30-50 г/м².",
      basePrice: rub(490),
      isHit: true,
      weightGrams: 5_000,
      countryOfOrigin: "Россия",
    },
    {
      name: "Калий сернокислый 1 кг",
      slug: slug("Калий сернокислый 1 кг") + "-" + ++i,
      sku: nextSku("UD"),
      categoryId: fert.id,
      shortDesc: "Сульфат калия 50% K₂O",
      description: "Бесхлорное калийное удобрение. Подходит для всех культур.",
      basePrice: rub(290),
      weightGrams: 1_000,
      countryOfOrigin: "Россия",
    },
    {
      name: "Удобрение Фертика Универсал 5 кг",
      slug: slug("Фертика Универсал 5 кг") + "-" + ++i,
      sku: nextSku("UD"),
      categoryId: fert.id,
      shortDesc: "Гранулированное NPK + микроэлементы",
      description: "Финская формула NPK 12-8-14 с магнием и комплексом микроэлементов. Для овощных и плодовых культур.",
      basePrice: rub(890),
      isHit: true,
      weightGrams: 5_000,
      countryOfOrigin: "Россия",
    },
    {
      name: "Аммиачная селитра 3 кг",
      slug: slug("Аммиачная селитра 3 кг") + "-" + ++i,
      sku: nextSku("UD"),
      categoryId: fert.id,
      shortDesc: "Азотное удобрение, 34% N",
      description: "Гранулированная аммиачная селитра. Применяется при ранневесенней подкормке.",
      basePrice: rub(390),
      weightGrams: 3_000,
      countryOfOrigin: "Россия",
    },
  );

  // ───── Органические удобрения ─────
  const org = cats["organicheskie-udobreniya"];
  products.push(
    {
      name: "Биогумус «Дары Дальнего Востока» 5 л",
      slug: slug("Биогумус 5 л") + "-" + ++i,
      sku: nextSku("OG"),
      categoryId: org.id,
      shortDesc: "Концентрированный жидкий биогумус",
      description: "Натуральное органическое удобрение из вермикомпоста. Безопасно для овощей и ягод.",
      basePrice: rub(390),
      weightGrams: 5_500,
      countryOfOrigin: "Россия",
    },
    {
      name: "Конский навоз перепревший 30 л",
      slug: slug("Конский навоз 30 л") + "-" + ++i,
      sku: nextSku("OG"),
      categoryId: org.id,
      shortDesc: "Натуральная органика для грядок",
      description: "Перепревший конский навоз в гранулах. Улучшает структуру почвы, обогащает гумусом.",
      basePrice: rub(490),
      isHit: true,
      weightGrams: 12_000,
      countryOfOrigin: "Россия",
    },
    {
      name: "Зола древесная 1 кг",
      slug: slug("Зола древесная 1 кг") + "-" + ++i,
      sku: nextSku("OG"),
      categoryId: org.id,
      shortDesc: "Природный раскислитель и калий",
      description: "Чистая древесная зола берёзы. Источник калия и микроэлементов, снижает кислотность почвы.",
      basePrice: rub(190),
      weightGrams: 1_000,
      countryOfOrigin: "Россия",
    },
    {
      name: "Куриный помёт гранулированный «Куровит» 5 кг",
      slug: slug("Куровит 5 кг") + "-" + ++i,
      sku: nextSku("OG"),
      categoryId: org.id,
      shortDesc: "Концентрированное органическое удобрение",
      description: "Высушенный гранулированный птичий помёт. Богат азотом, фосфором и калием.",
      basePrice: rub(390),
      comparePrice: rub(490),
      weightGrams: 5_000,
      countryOfOrigin: "Россия",
    }
  );

  // ───── Средства от вредителей ─────
  const pest = cats["sredstva-ot-vrediteley"];
  products.push(
    {
      name: "Препарат от колорадского жука «Жукоед» 9 мл",
      slug: slug("Жукоед 9 мл") + "-" + ++i,
      sku: nextSku("SZ"),
      categoryId: pest.id,
      shortDesc: "Инсектицид от колорадского жука",
      description: "Двухкомпонентный препарат: альфа-циперметрин + клотианидин. Защита до 30 дней.",
      basePrice: rub(190),
      weightGrams: 30,
      countryOfOrigin: "Россия",
    },
    {
      name: "Фунгицид «Хом» 40 г",
      slug: slug("Фунгицид Хом 40 г") + "-" + ++i,
      sku: nextSku("SZ"),
      categoryId: pest.id,
      shortDesc: "Хлорокись меди от грибковых болезней",
      description: "Контактный фунгицид для защиты картофеля, томатов, винограда от фитофторы и парши.",
      basePrice: rub(90),
      weightGrams: 50,
      countryOfOrigin: "Россия",
    },
    {
      name: "Гербицид «Раундап» 50 мл",
      slug: slug("Раундап 50 мл") + "-" + ++i,
      sku: nextSku("SZ"),
      categoryId: pest.id,
      shortDesc: "Системный гербицид сплошного действия",
      description: "Глифосат 360 г/л. Эффективен против многолетних и однолетних сорняков, в том числе пырея.",
      basePrice: rub(290),
      isHit: true,
      weightGrams: 80,
      countryOfOrigin: "Россия",
    },
    {
      name: "Препарат «Фитоверм» 4 мл",
      slug: slug("Фитоверм 4 мл") + "-" + ++i,
      sku: nextSku("SZ"),
      categoryId: pest.id,
      shortDesc: "Биологический инсектоакарицид",
      description: "Безопасный биопрепарат от тли, паутинного клеща, трипсов. Срок ожидания 2-3 дня.",
      basePrice: rub(80),
      isNew: true,
      weightGrams: 10,
      countryOfOrigin: "Россия",
    }
  );

  // ───── Стимуляторы роста ─────
  const stim = cats["stimulyatory-rosta"];
  products.push(
    {
      name: "Стимулятор роста «Корневин» 5 г",
      slug: slug("Корневин 5 г") + "-" + ++i,
      sku: nextSku("ST"),
      categoryId: stim.id,
      shortDesc: "Стимулятор корнеобразования",
      description: "Активное вещество — индолилмасляная кислота. Для саженцев, черенков и рассады.",
      basePrice: rub(80),
      weightGrams: 10,
      countryOfOrigin: "Россия",
    },
    {
      name: "Эпин-Экстра 1 мл",
      slug: slug("Эпин-Экстра 1 мл") + "-" + ++i,
      sku: nextSku("ST"),
      categoryId: stim.id,
      shortDesc: "Антистрессовый адаптоген для растений",
      description: "Биостимулятор на основе эпибрассинолида. Повышает устойчивость к заморозкам и засухе.",
      basePrice: rub(60),
      weightGrams: 5,
      countryOfOrigin: "Россия",
    },
    {
      name: "Циркон 1 мл",
      slug: slug("Циркон 1 мл") + "-" + ++i,
      sku: nextSku("ST"),
      categoryId: stim.id,
      shortDesc: "Регулятор роста и иммуностимулятор",
      description: "Стимулирует прорастание семян, образование корней, защищает от болезней.",
      basePrice: rub(70),
      weightGrams: 5,
      countryOfOrigin: "Россия",
    },
    {
      name: "Гумат калия «БиоМастер» 500 мл",
      slug: slug("Гумат калия БиоМастер 500 мл") + "-" + ++i,
      sku: nextSku("ST"),
      categoryId: stim.id,
      shortDesc: "Жидкий гуминовый стимулятор",
      description: "Концентрированный гумат калия для подкормки и обработки семян. Расход 50 мл на 10 л воды.",
      basePrice: rub(290),
      isFeatured: true,
      weightGrams: 600,
      countryOfOrigin: "Россия",
    }
  );

  // ───── Семена овощей ─────
  const veg = cats["semena-ovoschey"];
  products.push(
    {
      name: "Семена огурцов «Маша F1»",
      slug: slug("Семена огурцы Маша F1") + "-" + ++i,
      sku: nextSku("SE"),
      categoryId: veg.id,
      shortDesc: "Партенокарпический гибрид",
      description: "Раннеспелый огурец, корнишонного типа. Для теплиц и открытого грунта.",
      basePrice: rub(45),
      weightGrams: 10,
      countryOfOrigin: "Россия",
    },
    {
      name: "Семена томатов «Бычье сердце»",
      slug: slug("Семена томаты Бычье сердце") + "-" + ++i,
      sku: nextSku("SE"),
      categoryId: veg.id,
      shortDesc: "Сорт томата, средне-поздний",
      description: "Крупноплодный сорт, плоды до 500 г. Для теплиц.",
      basePrice: rub(60),
      isHit: true,
      weightGrams: 10,
      countryOfOrigin: "Россия",
    },
    {
      name: "Семена перца «Калифорнийское чудо»",
      slug: slug("Семена перец Калифорнийское чудо") + "-" + ++i,
      sku: nextSku("SE"),
      categoryId: veg.id,
      shortDesc: "Сладкий перец, среднеспелый",
      description: "Кубовидные плоды массой 130-160 г, толщина стенки 7 мм. Для теплиц и открытого грунта.",
      basePrice: rub(35),
      weightGrams: 5,
      countryOfOrigin: "Россия",
    },
    {
      name: "Семена моркови «Нантская 4»",
      slug: slug("Семена морковь Нантская 4") + "-" + ++i,
      sku: nextSku("SE"),
      categoryId: veg.id,
      shortDesc: "Среднеспелый сорт моркови",
      description: "Классический сорт с цилиндрическими корнеплодами 14-16 см. Подходит для хранения.",
      basePrice: rub(25),
      weightGrams: 5,
      countryOfOrigin: "Россия",
    },
    {
      name: "Семена капусты «Слава 1305»",
      slug: slug("Семена капуста Слава 1305") + "-" + ++i,
      sku: nextSku("SE"),
      categoryId: veg.id,
      shortDesc: "Среднеспелая белокочанная капуста",
      description: "Кочаны до 4.5 кг, отличные вкусовые качества. Универсального назначения.",
      basePrice: rub(30),
      isNew: true,
      weightGrams: 5,
      countryOfOrigin: "Россия",
    },
    {
      name: "Семена редиса «Чемпион»",
      slug: slug("Семена редис Чемпион") + "-" + ++i,
      sku: nextSku("SE"),
      categoryId: veg.id,
      shortDesc: "Раннеспелый редис, 22-25 дней",
      description: "Корнеплоды 18-20 г, ярко-малиновые, не дрябнут. Для открытого грунта и теплиц.",
      basePrice: rub(40),
      comparePrice: rub(55),
      weightGrams: 10,
      countryOfOrigin: "Россия",
    },
  );

  // ───── Семена цветов ─────
  const flowers = cats["semena-tsvetov"];
  products.push(
    {
      name: "Семена петунии «Каскадная смесь»",
      slug: slug("Семена петуния каскадная смесь") + "-" + ++i,
      sku: nextSku("SC"),
      categoryId: flowers.id,
      shortDesc: "Ампельная петуния микс цветов",
      description: "Каскадные побеги до 80 см. Подходит для подвесных кашпо.",
      basePrice: rub(85),
      weightGrams: 5,
      countryOfOrigin: "Россия",
    },
    {
      name: "Семена бархатцев «Лимонные»",
      slug: slug("Семена бархатцы лимонные") + "-" + ++i,
      sku: nextSku("SC"),
      categoryId: flowers.id,
      shortDesc: "Низкорослые бархатцы для клумб",
      description: "Компактные кустики высотой 25-30 см. Цветение всё лето до заморозков.",
      basePrice: rub(35),
      weightGrams: 5,
      countryOfOrigin: "Россия",
    },
    {
      name: "Семена космеи «Махровая смесь»",
      slug: slug("Семена космея махровая смесь") + "-" + ++i,
      sku: nextSku("SC"),
      categoryId: flowers.id,
      shortDesc: "Высокорослая космея, микс окрасок",
      description: "Эффектные махровые цветки на высоких кустах до 120 см. Для бордюров и срезки.",
      basePrice: rub(50),
      isNew: true,
      weightGrams: 5,
      countryOfOrigin: "Россия",
    },
    {
      name: "Семена настурции «Везувий»",
      slug: slug("Семена настурция Везувий") + "-" + ++i,
      sku: nextSku("SC"),
      categoryId: flowers.id,
      shortDesc: "Полуплетистая настурция, оранжево-красная",
      description: "Высота побегов до 30 см. Подходит для рабаток и подвесных кашпо.",
      basePrice: rub(40),
      weightGrams: 10,
      countryOfOrigin: "Россия",
    },
    {
      name: "Семена астры «Королева рынка»",
      slug: slug("Семена астра Королева рынка") + "-" + ++i,
      sku: nextSku("SC"),
      categoryId: flowers.id,
      shortDesc: "Срезочная астра, смесь цветов",
      description: "Высокорослые кусты до 70 см с крупными махровыми соцветиями. Идеальна на срезку.",
      basePrice: rub(45),
      comparePrice: rub(60),
      isHit: true,
      weightGrams: 5,
      countryOfOrigin: "Россия",
    },
    {
      name: "Семена циннии «Калифорнийский гигант»",
      slug: slug("Семена цинния калифорнийский гигант") + "-" + ++i,
      sku: nextSku("SC"),
      categoryId: flowers.id,
      shortDesc: "Высокорослая цинния, смесь",
      description: "Соцветия до 14 см в диаметре, кусты до 100 см. Длительное цветение, отличная срезка.",
      basePrice: rub(55),
      weightGrams: 5,
      countryOfOrigin: "Россия",
    }
  );

  // ───── Газонные смеси ─────
  const gazon = cats["gazonnye-smesi"];
  products.push(
    {
      name: "Газонная смесь «Универсальная» 5 кг",
      slug: slug("Газонная смесь универсальная 5 кг") + "-" + ++i,
      sku: nextSku("GS"),
      categoryId: gazon.id,
      shortDesc: "Многолетняя травосмесь",
      description: "Овсяница красная, мятлик луговой, райграс пастбищный. Расход 30-50 г/м².",
      basePrice: rub(1_290),
      weightGrams: 5_000,
      countryOfOrigin: "Россия",
    },
    {
      name: "Газонная смесь «Спортивная» 1 кг",
      slug: slug("Газонная смесь Спортивная 1 кг") + "-" + ++i,
      sku: nextSku("GS"),
      categoryId: gazon.id,
      shortDesc: "Износостойкая травосмесь",
      description: "Райграс многолетний, овсяница красная и тростниковая. Устойчива к вытаптыванию.",
      basePrice: rub(390),
      isHit: true,
      weightGrams: 1_000,
      countryOfOrigin: "Россия",
    },
    {
      name: "Газонная смесь «Теневая» 10 кг",
      slug: slug("Газонная смесь теневая 10 кг") + "-" + ++i,
      sku: nextSku("GS"),
      categoryId: gazon.id,
      shortDesc: "Травосмесь для тенистых участков",
      description: "Овсяница овечья и красная, мятлик дубравный. Для участков под деревьями и у заборов.",
      basePrice: rub(2_390),
      isFeatured: true,
      isNew: true,
      weightGrams: 10_000,
      countryOfOrigin: "Россия",
    },
    {
      name: "Газонная смесь «Быстрый газон» 2 кг",
      slug: slug("Газонная смесь быстрый газон 2 кг") + "-" + ++i,
      sku: nextSku("GS"),
      categoryId: gazon.id,
      shortDesc: "Травосмесь быстрого всхода",
      description: "Преобладание райграса. Первые всходы через 5-7 дней, готовый газон за 1.5 месяца.",
      basePrice: rub(590),
      comparePrice: rub(790),
      weightGrams: 2_000,
      countryOfOrigin: "Россия",
    }
  );

  // ───── Теплицы из поликарбоната ─────
  const tpolik = cats["teplitsy-iz-polikarbonata"];
  products.push(
    {
      name: "Теплица «Дачник» 3×4 м с поликарбонатом 4 мм",
      slug: slug("Теплица Дачник 3х4") + "-" + ++i,
      sku: nextSku("TP"),
      categoryId: tpolik.id,
      shortDesc: "Каркас 25×25 мм + поликарбонат 4 мм",
      description: "Стандартная теплица 3×4×2 м. Двери и форточки с обоих торцов. Срок службы поликарбоната 8 лет.",
      basePrice: rub(28_900),
      isFeatured: true,
      weightGrams: 75_000,
      warranty: "Каркас 5 лет, поликарбонат 8 лет",
      countryOfOrigin: "Россия",
    },
    {
      name: "Теплица «Кремлёвская Люкс» 3×6 м",
      slug: slug("Теплица Кремлёвская Люкс 3х6") + "-" + ++i,
      sku: nextSku("TP"),
      categoryId: tpolik.id,
      shortDesc: "Усиленный каркас 40×20 мм, поликарбонат 4 мм",
      description: "Профильная труба 40×20 мм с шагом дуг 67 см. Поликарбонат премиум 4 мм. Выдерживает снег до 250 кг/м².",
      basePrice: rub(48_900),
      isHit: true,
      weightGrams: 145_000,
      warranty: "Каркас 10 лет, поликарбонат 10 лет",
      countryOfOrigin: "Россия",
    },
    {
      name: "Теплица «Урожай ПК» 2×4 м",
      slug: slug("Теплица Урожай ПК 2х4") + "-" + ++i,
      sku: nextSku("TP"),
      categoryId: tpolik.id,
      shortDesc: "Компактная теплица для дачи",
      description: "Каркас 20×20 мм, поликарбонат 4 мм. Подходит для небольших участков. Сборка без сварки.",
      basePrice: rub(19_900),
      comparePrice: rub(24_900),
      weightGrams: 52_000,
      warranty: "Каркас 5 лет, поликарбонат 7 лет",
      countryOfOrigin: "Россия",
    },
    {
      name: "Теплица «Сибирская усиленная» 3×8 м",
      slug: slug("Теплица Сибирская усиленная 3х8") + "-" + ++i,
      sku: nextSku("TP"),
      categoryId: tpolik.id,
      shortDesc: "Зимняя теплица для тяжёлых снеговых нагрузок",
      description: "Профиль 40×40 мм, шаг дуг 50 см, поликарбонат 6 мм. Расчётная снеговая нагрузка до 400 кг/м².",
      basePrice: rub(72_500),
      isFeatured: true,
      isNew: true,
      weightGrams: 215_000,
      warranty: "Каркас 15 лет, поликарбонат 10 лет",
      countryOfOrigin: "Россия",
    },
    {
      name: "Теплица «Капля» 3×4 м арочная",
      slug: slug("Теплица Капля 3х4") + "-" + ++i,
      sku: nextSku("TP"),
      categoryId: tpolik.id,
      shortDesc: "Каплевидная форма с высоким коньком",
      description: "Высота 2.4 м для рослых томатов. Снег скатывается с крыши, риск обрушения минимален.",
      basePrice: rub(34_900),
      weightGrams: 88_000,
      warranty: "Каркас 5 лет, поликарбонат 8 лет",
      countryOfOrigin: "Россия",
    },
    {
      name: "Теплица «Мини» 2×2 м для рассады",
      slug: slug("Теплица Мини 2х2") + "-" + ++i,
      sku: nextSku("TP"),
      categoryId: tpolik.id,
      shortDesc: "Компактная теплица 4 м²",
      description: "Маленькая теплица для рассады и зелени. Поликарбонат 4 мм, удобна на маленьких участках.",
      basePrice: rub(11_900),
      isNew: true,
      weightGrams: 24_000,
      warranty: "Каркас 3 года, поликарбонат 5 лет",
      countryOfOrigin: "Россия",
    }
  );

  // ───── Парники ─────
  const parniki = cats["parniki"];
  products.push(
    {
      name: "Парник раскладной «Бабочка» 2 м",
      slug: slug("Парник бабочка 2м") + "-" + ++i,
      sku: nextSku("PR"),
      categoryId: parniki.id,
      shortDesc: "Парник с поликарбонатом, длина 2 м",
      description: "Конструкция «бабочка» с откидными форточками. Каркас металлический, поликарбонат 4 мм.",
      basePrice: rub(7_900),
      weightGrams: 18_000,
      countryOfOrigin: "Россия",
    },
    {
      name: "Парник «Хлебница» 2 м",
      slug: slug("Парник Хлебница 2м") + "-" + ++i,
      sku: nextSku("PR"),
      categoryId: parniki.id,
      shortDesc: "Сдвижной парник с поликарбонатом",
      description: "Удобная сдвижная конструкция верхней части. Поликарбонат 4 мм, оцинкованный каркас.",
      basePrice: rub(8_900),
      isHit: true,
      weightGrams: 19_000,
      countryOfOrigin: "Россия",
    },
    {
      name: "Парник «Подснежник» 6 м с дугами и плёнкой",
      slug: slug("Парник Подснежник 6м") + "-" + ++i,
      sku: nextSku("PR"),
      categoryId: parniki.id,
      shortDesc: "Готовый парник 6 м с укрывным материалом",
      description: "Семь стальных дуг с пластиковым покрытием, агроволокно 42 г/м². Длина в собранном виде 6 м.",
      basePrice: rub(2_490),
      comparePrice: rub(2_990),
      weightGrams: 4_500,
      countryOfOrigin: "Россия",
    },
    {
      name: "Парник «Огурчик» 4 м",
      slug: slug("Парник Огурчик 4м") + "-" + ++i,
      sku: nextSku("PR"),
      categoryId: parniki.id,
      shortDesc: "Каркасный парник под плёнку",
      description: "5 стальных дуг, агроволокно 60 г/м² с тканевыми завязками. Удобен для огурцов и зелени.",
      basePrice: rub(1_490),
      weightGrams: 3_200,
      countryOfOrigin: "Россия",
    },
    {
      name: "Парник балконный «Грибок» 1.2 м",
      slug: slug("Парник балконный Грибок") + "-" + ++i,
      sku: nextSku("PR"),
      categoryId: parniki.id,
      shortDesc: "Мини-парник для балкона и теплицы",
      description: "Стеллаж с укрытием 4 полки. Чехол из армированной плёнки, легко снимается.",
      basePrice: rub(2_290),
      isNew: true,
      weightGrams: 4_000,
      countryOfOrigin: "Россия",
    },
    {
      name: "Парник пристенный «Терраса» 3 м",
      slug: slug("Парник Терраса 3м") + "-" + ++i,
      sku: nextSku("PR"),
      categoryId: parniki.id,
      shortDesc: "Пристенный парник к стене дома",
      description: "Односкатная конструкция с поликарбонатом 4 мм. Крепится к стене, экономит место.",
      basePrice: rub(6_990),
      isFeatured: true,
      weightGrams: 14_000,
      warranty: "5 лет",
      countryOfOrigin: "Россия",
    }
  );

  // ───── Дуги и укрывной материал ─────
  const arcs = cats["dugi-i-ukryvnoy-material"];
  products.push(
    {
      name: "Агроволокно белое 60 г/м², 3.2×10 м",
      slug: slug("Агроволокно 60 3.2x10") + "-" + ++i,
      sku: nextSku("UM"),
      categoryId: arcs.id,
      shortDesc: "Укрывной нетканый материал",
      description: "Защита от заморозков до -7°C, пропускает воздух и воду. УФ-стабилизатор.",
      basePrice: rub(890),
      weightGrams: 2_000,
      countryOfOrigin: "Россия",
    },
    {
      name: "Дуги парниковые ПНД 1 м, 10 шт",
      slug: slug("Дуги ПНД 1м 10шт") + "-" + ++i,
      sku: nextSku("UM"),
      categoryId: arcs.id,
      shortDesc: "Пластиковые парниковые дуги",
      description: "Полиэтиленовые дуги диаметром 20 мм. Лёгкие, не ржавеют, многоразовые.",
      basePrice: rub(490),
      isHit: true,
      weightGrams: 1_500,
      countryOfOrigin: "Россия",
    },
    {
      name: "Плёнка тепличная армированная 4×10 м, 200 мкм",
      slug: slug("Плёнка армированная 4х10") + "-" + ++i,
      sku: nextSku("UM"),
      categoryId: arcs.id,
      shortDesc: "Армированная полиэтиленовая плёнка",
      description: "Усиленная полиэфирной сеткой. Срок службы до 5 сезонов, морозостойкость до -40°C.",
      basePrice: rub(2_990),
      isFeatured: true,
      weightGrams: 5_000,
      countryOfOrigin: "Россия",
    },
    {
      name: "Чёрное мульчирующее агроволокно 60 г/м², 1.6×10 м",
      slug: slug("Мульча агроволокно чёрное 60") + "-" + ++i,
      sku: nextSku("UM"),
      categoryId: arcs.id,
      shortDesc: "Мульчирующий нетканый материал",
      description: "Подавляет рост сорняков, сохраняет влагу. Для клубники и грядок. УФ-стабилизатор.",
      basePrice: rub(590),
      comparePrice: rub(790),
      isNew: true,
      weightGrams: 1_200,
      countryOfOrigin: "Россия",
    }
  );

  // ───── Сварочные аппараты ─────
  const welders = cats["svarochnye-apparaty"];
  products.push(
    {
      name: "Сварочный инвертор Кратон ARC-200",
      slug: slug("Сварочный Кратон ARC-200") + "-" + ++i,
      sku: nextSku("SV"),
      categoryId: welders.id,
      brandId: brandByName["Кратон"],
      shortDesc: "Инвертор MMA 200 А, ПВ 60%",
      description: "Сварочный инвертор для электродов до 4 мм. Hot Start, Anti-Stick, Arc Force.",
      basePrice: rub(7_990),
      isHit: true,
      weightGrams: 4_500,
      warranty: "24 месяца",
      countryOfOrigin: "Россия",
    },
    {
      name: "Сварочный инвертор Patriot WM 220C MMA",
      slug: slug("Сварочный Patriot WM 220C") + "-" + ++i,
      sku: nextSku("SV"),
      categoryId: welders.id,
      brandId: brandByName["Patriot"],
      shortDesc: "Инвертор MMA 220 А, IGBT",
      description: "Сварочный инвертор IGBT 220 А, электроды до 5 мм. В комплекте кабели и маска.",
      basePrice: rub(9_490),
      comparePrice: rub(11_900),
      weightGrams: 5_200,
      warranty: "24 месяца",
      countryOfOrigin: "Россия",
    },
    {
      name: "Сварочный полуавтомат Зубр МИГ-200",
      slug: slug("Полуавтомат Зубр МИГ-200") + "-" + ++i,
      sku: nextSku("SV"),
      categoryId: welders.id,
      brandId: brandByName["Зубр"],
      shortDesc: "Полуавтомат MIG/MAG 200 А",
      description: "Полуавтоматический сварочный аппарат для проволоки 0.8-1.0 мм. Двухроликовый протяжный механизм.",
      basePrice: rub(28_900),
      isFeatured: true,
      isNew: true,
      weightGrams: 17_500,
      warranty: "60 месяцев",
      countryOfOrigin: "Россия",
    },
    {
      name: "Маска сварщика «Хамелеон» Кратон WH-3",
      slug: slug("Маска Кратон WH-3") + "-" + ++i,
      sku: nextSku("SV"),
      categoryId: welders.id,
      brandId: brandByName["Кратон"],
      shortDesc: "Автозатемняющая маска DIN 9-13",
      description: "Маска сварщика с автоматическим затемнением. Регулировка чувствительности и времени осветления.",
      basePrice: rub(2_990),
      weightGrams: 600,
      warranty: "12 месяцев",
      countryOfOrigin: "Россия",
    },
    {
      name: "Сварочный инвертор Hyundai MMA-160",
      slug: slug("Сварочный Hyundai MMA-160") + "-" + ++i,
      sku: nextSku("SV"),
      categoryId: welders.id,
      brandId: brandByName["Hyundai"],
      shortDesc: "Бытовой инвертор 160 А",
      description: "Компактный сварочный инвертор для бытовых задач. Электроды до 3.2 мм, ПВ 60%.",
      basePrice: rub(5_990),
      weightGrams: 3_800,
      warranty: "24 месяца",
      countryOfOrigin: "Корея",
    }
  );

  // ───── Электроды ─────
  const electrodes = cats["elektrody-i-provoloka"];
  products.push(
    {
      name: "Электроды МР-3 диаметр 3 мм, 5 кг",
      slug: slug("Электроды МР-3 3мм 5кг") + "-" + ++i,
      sku: nextSku("EL"),
      categoryId: electrodes.id,
      shortDesc: "Универсальные электроды MMA",
      description: "Для сварки углеродистых сталей. Диаметр 3 мм, упаковка 5 кг.",
      basePrice: rub(990),
      weightGrams: 5_000,
      countryOfOrigin: "Россия",
    },
    {
      name: "Электроды УОНИ-13/55 диаметр 3 мм, 5 кг",
      slug: slug("Электроды УОНИ-13/55 3мм 5кг") + "-" + ++i,
      sku: nextSku("EL"),
      categoryId: electrodes.id,
      shortDesc: "Электроды для ответственных конструкций",
      description: "Электроды с основным покрытием для сварки ответственных металлоконструкций. Низководородные швы.",
      basePrice: rub(1_290),
      isHit: true,
      weightGrams: 5_000,
      countryOfOrigin: "Россия",
    },
    {
      name: "Электроды АНО-21 диаметр 3 мм, 1 кг",
      slug: slug("Электроды АНО-21 3мм 1кг") + "-" + ++i,
      sku: nextSku("EL"),
      categoryId: electrodes.id,
      shortDesc: "Рутиловые электроды для бытовой сварки",
      description: "Лёгкое зажигание дуги, минимальное разбрызгивание. Подходят для постоянного и переменного тока.",
      basePrice: rub(290),
      weightGrams: 1_000,
      countryOfOrigin: "Россия",
    },
    {
      name: "Сварочная проволока СВ-08Г2С 0.8 мм, 5 кг",
      slug: slug("Проволока СВ-08Г2С 0.8 5кг") + "-" + ++i,
      sku: nextSku("EL"),
      categoryId: electrodes.id,
      shortDesc: "Омеднённая проволока для MIG/MAG",
      description: "Сварочная проволока 0.8 мм для полуавтомата в среде защитного газа CO2.",
      basePrice: rub(1_490),
      comparePrice: rub(1_790),
      isNew: true,
      weightGrams: 5_500,
      countryOfOrigin: "Россия",
    },
    {
      name: "Электроды ОЗС-12 диаметр 4 мм, 5 кг",
      slug: slug("Электроды ОЗС-12 4мм 5кг") + "-" + ++i,
      sku: nextSku("EL"),
      categoryId: electrodes.id,
      shortDesc: "Универсальные электроды 4 мм",
      description: "Для сварки конструкций из углеродистых сталей. Стабильное горение дуги.",
      basePrice: rub(1_190),
      weightGrams: 5_000,
      countryOfOrigin: "Россия",
    },
    {
      name: "Проволока вязальная оцинкованная 1 мм, 1 кг",
      slug: slug("Проволока вязальная 1мм 1кг") + "-" + ++i,
      sku: nextSku("EL"),
      categoryId: electrodes.id,
      shortDesc: "Оцинкованная вязальная проволока",
      description: "Для арматурных и подвязочных работ. Цинковое покрытие защищает от коррозии.",
      basePrice: rub(290),
      weightGrams: 1_000,
      countryOfOrigin: "Россия",
    }
  );

  // ───── Крепёж ─────
  const fasten = cats["krepezh"];
  products.push(
    {
      name: "Саморезы по дереву 4×50 мм, 1 кг",
      slug: slug("Саморезы 4x50 1кг") + "-" + ++i,
      sku: nextSku("KR"),
      categoryId: fasten.id,
      shortDesc: "Чёрные фосфатированные саморезы",
      description: "Саморезы с потайной головкой PH2. Упаковка 1 кг (~250 шт).",
      basePrice: rub(290),
      weightGrams: 1_000,
      countryOfOrigin: "Россия",
    },
    {
      name: "Саморезы кровельные 4.8×35 мм, 250 шт",
      slug: slug("Саморезы кровельные 4.8x35") + "-" + ++i,
      sku: nextSku("KR"),
      categoryId: fasten.id,
      shortDesc: "Кровельные саморезы с EPDM-шайбой",
      description: "Для крепления профлиста и металлочерепицы. Сверло, шестигранная головка, прокладка EPDM.",
      basePrice: rub(490),
      isHit: true,
      weightGrams: 800,
      countryOfOrigin: "Россия",
    },
    {
      name: "Анкеры клиновые 10×100 мм, 25 шт",
      slug: slug("Анкеры клиновые 10x100 25шт") + "-" + ++i,
      sku: nextSku("KR"),
      categoryId: fasten.id,
      shortDesc: "Клиновые анкеры для бетона",
      description: "Стальные оцинкованные анкеры для крепления к бетону, кирпичу, камню.",
      basePrice: rub(890),
      weightGrams: 2_500,
      countryOfOrigin: "Россия",
    },
    {
      name: "Гвозди строительные 100 мм, 5 кг",
      slug: slug("Гвозди 100мм 5кг") + "-" + ++i,
      sku: nextSku("KR"),
      categoryId: fasten.id,
      shortDesc: "Стальные строительные гвозди",
      description: "Кованые гвозди ГОСТ 4028-63. Применяются в общестроительных работах.",
      basePrice: rub(490),
      weightGrams: 5_000,
      countryOfOrigin: "Россия",
    },
    {
      name: "Болты с гайками M10×80, 20 шт",
      slug: slug("Болты M10x80 20шт") + "-" + ++i,
      sku: nextSku("KR"),
      categoryId: fasten.id,
      shortDesc: "Болты оцинкованные с гайками и шайбами",
      description: "Болты класса прочности 5.8 с гайками и плоскими шайбами. Оцинкованное покрытие.",
      basePrice: rub(390),
      comparePrice: rub(490),
      isNew: true,
      weightGrams: 1_200,
      countryOfOrigin: "Россия",
    }
  );

  // ───── СИЗ ─────
  const gloves = cats["perchatki"];
  products.push(
    {
      name: "Перчатки нитриловые «Гранат», 12 пар",
      slug: slug("Перчатки нитриловые гранат 12 пар") + "-" + ++i,
      sku: nextSku("SI"),
      categoryId: gloves.id,
      shortDesc: "Маслобензостойкие перчатки",
      description: "Хб основа с нитриловым покрытием. Размер 10 (XL).",
      basePrice: rub(890),
      weightGrams: 800,
      countryOfOrigin: "Россия",
    },
    {
      name: "Перчатки хб с ПВХ-точкой «Стандарт», 10 пар",
      slug: slug("Перчатки ПВХ Стандарт 10 пар") + "-" + ++i,
      sku: nextSku("SI"),
      categoryId: gloves.id,
      shortDesc: "Бюджетные хб перчатки",
      description: "Классические хб перчатки 4-нитка с защитным ПВХ-покрытием «точка». Размер универсальный.",
      basePrice: rub(290),
      isHit: true,
      weightGrams: 500,
      countryOfOrigin: "Россия",
    },
    {
      name: "Перчатки садовые с латексным покрытием «Стелла»",
      slug: slug("Перчатки садовые Стелла") + "-" + ++i,
      sku: nextSku("SI"),
      categoryId: gloves.id,
      shortDesc: "Удобные садовые перчатки",
      description: "Тонкие нейлоновые перчатки с рифлёным латексным покрытием ладони. Хорошее сцепление.",
      basePrice: rub(190),
      weightGrams: 60,
      countryOfOrigin: "Россия",
    },
    {
      name: "Перчатки спилковые сварщика «Краги»",
      slug: slug("Перчатки сварщика краги") + "-" + ++i,
      sku: nextSku("SI"),
      categoryId: gloves.id,
      shortDesc: "Термостойкие спилковые краги",
      description: "Длинные краги из коровьего спилка с подкладкой. Защита от искр, брызг металла, порезов.",
      basePrice: rub(490),
      comparePrice: rub(690),
      isNew: true,
      weightGrams: 350,
      countryOfOrigin: "Россия",
    }
  );

  const goggles = cats["ochki-i-schitki"];
  products.push(
    {
      name: "Очки защитные открытые 3M Virtua",
      slug: slug("Очки 3M Virtua") + "-" + ++i,
      sku: nextSku("OC"),
      categoryId: goggles.id,
      shortDesc: "Открытые защитные очки",
      description: "Поликарбонатные линзы, защита от УФ, антизапотевающее покрытие.",
      basePrice: rub(390),
      weightGrams: 50,
      countryOfOrigin: "США",
    },
    {
      name: "Очки защитные закрытые «Зубр Эксперт»",
      slug: slug("Очки Зубр Эксперт закрытые") + "-" + ++i,
      sku: nextSku("OC"),
      categoryId: goggles.id,
      brandId: brandByName["Зубр"],
      shortDesc: "Закрытые очки с непрямой вентиляцией",
      description: "Защита от пыли, брызг и крупных частиц. Антизапотевающее покрытие, регулируемый ремешок.",
      basePrice: rub(290),
      weightGrams: 80,
      countryOfOrigin: "Россия",
    },
    {
      name: "Щиток лицевой защитный НБТ-1 «Визион»",
      slug: slug("Щиток НБТ-1 Визион") + "-" + ++i,
      sku: nextSku("OC"),
      categoryId: goggles.id,
      shortDesc: "Прозрачный лицевой щиток",
      description: "Поликарбонатный щиток на наголовнике. Защищает лицо при работе с триммером и УШМ.",
      basePrice: rub(490),
      isFeatured: true,
      weightGrams: 250,
      countryOfOrigin: "Россия",
    },
    {
      name: "Маска защитная сетчатая «Косарь» Husqvarna",
      slug: slug("Маска Husqvarna косарь") + "-" + ++i,
      sku: nextSku("OC"),
      categoryId: goggles.id,
      brandId: brandByName["Husqvarna"],
      shortDesc: "Сетчатый щиток для триммера",
      description: "Сетчатая маска-наушники Husqvarna для работы с мотокосой. SNR 25 дБ, удобный наголовник.",
      basePrice: rub(2_490),
      isHit: true,
      weightGrams: 350,
      warranty: "12 месяцев",
      countryOfOrigin: "Швеция",
    }
  );

  const resp = cats["respiratory"];
  products.push(
    {
      name: "Респиратор «Лепесток-200», 5 шт",
      slug: slug("Респиратор лепесток 200 5шт") + "-" + ++i,
      sku: nextSku("RP"),
      categoryId: resp.id,
      shortDesc: "Респиратор FFP1, 5 штук",
      description: "Защита от пыли и аэрозолей. Класс защиты FFP1.",
      basePrice: rub(290),
      weightGrams: 100,
      countryOfOrigin: "Россия",
    },
    {
      name: "Респиратор 3M 8101 FFP1, 1 шт",
      slug: slug("Респиратор 3M 8101 FFP1") + "-" + ++i,
      sku: nextSku("RP"),
      categoryId: resp.id,
      shortDesc: "Чашечный респиратор FFP1",
      description: "Складной респиратор с регулируемым носовым зажимом. Эффективная защита от нетоксичной пыли.",
      basePrice: rub(190),
      isNew: true,
      weightGrams: 30,
      countryOfOrigin: "США",
    },
    {
      name: "Полумаска РПГ-67 с фильтрами А1",
      slug: slug("Полумаска РПГ-67 А1") + "-" + ++i,
      sku: nextSku("RP"),
      categoryId: resp.id,
      shortDesc: "Полумаска от паров и газов",
      description: "Резиновая полумаска с двумя фильтрами А1 для защиты от органических паров и аэрозолей.",
      basePrice: rub(1_290),
      comparePrice: rub(1_590),
      isFeatured: true,
      weightGrams: 450,
      countryOfOrigin: "Россия",
    },
    {
      name: "Респиратор «Алина-200» FFP2, 5 шт",
      slug: slug("Респиратор Алина 200 FFP2") + "-" + ++i,
      sku: nextSku("RP"),
      categoryId: resp.id,
      shortDesc: "Респиратор FFP2 с клапаном",
      description: "Российский респиратор класса FFP2 с клапаном выдоха. Защита от мелкодисперсной пыли и аэрозолей.",
      basePrice: rub(490),
      weightGrams: 120,
      countryOfOrigin: "Россия",
    }
  );

  const workwear = cats["rabochaya-odezhda"];
  products.push(
    {
      name: "Костюм рабочий «Фермер» хб, размер 52-54",
      slug: slug("Костюм рабочий Фермер 52-54") + "-" + ++i,
      sku: nextSku("RD"),
      categoryId: workwear.id,
      shortDesc: "Куртка + полукомбинезон",
      description: "Хлопок 100%, плотность 220 г/м². Усиленные карманы и колени.",
      basePrice: rub(1_990),
      weightGrams: 1_400,
      countryOfOrigin: "Россия",
    },
    {
      name: "Сапоги резиновые рабочие, размер 43",
      slug: slug("Сапоги резиновые 43") + "-" + ++i,
      sku: nextSku("RD"),
      categoryId: workwear.id,
      shortDesc: "Резиновые сапоги для дачи",
      description: "ПВХ-сапоги с морозостойкой формулой до -20°C. Утеплённый вкладыш в комплекте.",
      basePrice: rub(890),
      isHit: true,
      weightGrams: 1_500,
      countryOfOrigin: "Россия",
    },
    {
      name: "Костюм утеплённый «Зимний» р. 52-54",
      slug: slug("Костюм Зимний 52-54") + "-" + ++i,
      sku: nextSku("RD"),
      categoryId: workwear.id,
      shortDesc: "Зимний рабочий костюм до -20°C",
      description: "Куртка + полукомбинезон с утеплителем синтепон 200 г/м². Светоотражающие полосы.",
      basePrice: rub(4_990),
      comparePrice: rub(5_990),
      isFeatured: true,
      isNew: true,
      weightGrams: 3_200,
      countryOfOrigin: "Россия",
    },
    {
      name: "Жилет сигнальный СОП оранжевый, XL",
      slug: slug("Жилет сигнальный СОП XL") + "-" + ++i,
      sku: nextSku("RD"),
      categoryId: workwear.id,
      shortDesc: "Сигнальный жилет 2 класса",
      description: "Жилет с двумя горизонтальными светоотражающими полосами. Класс защиты 2.",
      basePrice: rub(390),
      weightGrams: 200,
      countryOfOrigin: "Россия",
    }
  );

  // ───── Канистры ─────
  const cans = cats["kanistry"];
  products.push({
    name: "Канистра пластиковая 20 л для ГСМ",
    slug: slug("Канистра 20 л ГСМ") + "-" + ++i,
    sku: nextSku("KN"),
    categoryId: cans.id,
    shortDesc: "Полиэтиленовая канистра под бензин и дизель",
    description: "HDPE, толщина стенки 3 мм. Гибкий носик в комплекте.",
    basePrice: rub(690),
    weightGrams: 1_200,
    countryOfOrigin: "Россия",
  });

  // ───── Баки для воды ─────
  const tanks = cats["baki-dlya-vody"];
  products.push({
    name: "Бак пластиковый «Молния» 200 л",
    slug: slug("Бак 200 л Молния") + "-" + ++i,
    sku: nextSku("BV"),
    categoryId: tanks.id,
    shortDesc: "Бак для душа и полива 200 л",
    description: "Полиэтиленовый бак с крышкой и патрубком. Чёрный цвет ускоряет нагрев воды.",
    basePrice: rub(2_990),
    weightGrams: 7_000,
    countryOfOrigin: "Россия",
  });

  // ───── Ёмкости ─────
  const containers = cats["emkosti-i-konteynery"];
  products.push({
    name: "Контейнер для хранения 50 л с крышкой",
    slug: slug("Контейнер 50 л") + "-" + ++i,
    sku: nextSku("KT"),
    categoryId: containers.id,
    shortDesc: "Универсальный пластиковый контейнер",
    description: "Прочный пластик, защёлкивающаяся крышка. Габариты 60×40×30 см.",
    basePrice: rub(890),
    weightGrams: 2_000,
    countryOfOrigin: "Россия",
  });

  // Локальные категориальные фотографии (см. /public/products/)
  const CATEGORY_IMAGES: Record<string, string> = {
    motobloki: "motoblok.jpg",
    kultivatory: "kultivator.jpg",
    benzopily: "benzopila.jpg",
    "motokosy-i-trimmery": "motokosa.jpg",
    generatory: "generator.jpg",
    snegouborschiki: "snegouborschik.jpg",
    "lopaty-i-vily": "lopata.jpg",
    "grabli-i-tyapki": "grabli.jpg",
    "sekatory-i-suchkorezy": "sekator.jpg",
    gazonokosilki: "gazonokosilka.jpg",
    "pily-i-nozhovki": "pila.jpg",
    "topory-i-koluny": "topor.jpg",
    "dreli-i-perforatory": "drel.jpg",
    shurupoverty: "shurupovert.jpg",
    "bolgarki-ushm": "ushm.jpg",
    lobziki: "lobzik.jpg",
    "sabelnye-pily": "sabelnaya.jpg",
    nasosy: "nasos.jpg",
    "shlangi-polivochnye": "shlang.jpg",
    raspyliteli: "raspylitel.jpg",
    "kapelnyy-poliv": "kapelnyy.jpg",
    "mineralnye-udobreniya": "udobreniya.jpg",
    "organicheskie-udobreniya": "biogumus.jpg",
    "sredstva-ot-vrediteley": "zhukoed.jpg",
    "stimulyatory-rosta": "kornevin.jpg",
    "semena-ovoschey": "semena-ovoschi.jpg",
    "semena-tsvetov": "semena-tsvety.jpg",
    "gazonnye-smesi": "gazon.jpg",
    "teplitsy-iz-polikarbonata": "teplitsa.jpg",
    parniki: "parnik.jpg",
    "dugi-i-ukryvnoy-material": "agrovolokno.jpg",
    "svarochnye-apparaty": "svarka.jpg",
    "elektrody-i-provoloka": "elektrody.jpg",
    krepezh: "krepezh.jpg",
    perchatki: "perchatki.jpg",
    "ochki-i-schitki": "ochki.jpg",
    respiratory: "respirator.jpg",
    "rabochaya-odezhda": "spetsodezhda.jpg",
    kanistry: "kanistra.jpg",
    "baki-dlya-vody": "bak.jpg",
    "yomkosti-i-konteynery": "konteyner.jpg",
    "emkosti-i-konteynery": "konteyner.jpg",
  };
  const slugById: Record<string, string> = {};
  for (const [slug, cat] of Object.entries(cats)) slugById[cat.id] = slug;
  const imageFor = (categoryId: string) => {
    const slug = slugById[categoryId];
    return `/products/${CATEGORY_IMAGES[slug] ?? "default.jpg"}`;
  };

  // Pareto-style distribution for salesCount: most products are mid-tier,
  // ~10% are bestsellers, ~30% are long-tail. Drives "Самое популярное" rail.
  function randomSales(): number {
    const r = Math.random();
    if (r < 0.1) return 200 + Math.floor(Math.random() * 300); // 10% — 200-500
    if (r < 0.3) return 80 + Math.floor(Math.random() * 120);  // 20% — 80-200
    if (r < 0.7) return 20 + Math.floor(Math.random() * 60);   // 40% — 20-80
    return Math.floor(Math.random() * 20);                     // 30% — 0-20
  }
  // 30-day window typically captures ~15-20% of lifetime sales for steady
  // SKUs. We model that with a 0.10–0.25 fraction so the bestseller rail
  // looks lived-in even before any real DELIVERED orders flow through.
  function rolling30(lifetime: number): number {
    return Math.floor(lifetime * (0.1 + Math.random() * 0.15));
  }
  // Spread createdAt across the last 18 months so "Только что в продаже"
  // shows actual chronological recency (newest first), and SKUs feel like
  // real catalog accumulation rather than all dropped at once.
  const now = Date.now();
  const EIGHTEEN_MONTHS_MS = 1000 * 60 * 60 * 24 * 30 * 18;
  function randomCreated() {
    return new Date(now - Math.random() * EIGHTEEN_MONTHS_MS);
  }

  // PP RF 924 + ZoZPP art. 18 list of technically complex products. Power
  // tools, generators, lawnmowers, welders fall in this group — they get a
  // mandatory "technically complex" notice on the product page.
  const COMPLEX_SUBCATS = new Set([
    "motobloki",
    "kultivatory",
    "benzopily",
    "motokosy-i-trimmery",
    "generatory",
    "snegouborschiki",
    "gazonokosilki",
    "dreli-i-perforatory",
    "shurupoverty",
    "bolgarki-ushm",
    "lobziki",
    "sabelnye-pily",
    "nasosy",
    "svarochnye-apparaty",
  ]);

  let created = 0;
  for (const data of products) {
    const createdAt = randomCreated();
    const subSlug = data.categoryId ? slugById[data.categoryId] ?? "" : "";
    const lifetimeSales = randomSales();
    const product = await db.product.create({
      data: {
        ...data,
        salesCount: lifetimeSales,
        salesLast30d: rolling30(lifetimeSales),
        createdAt,
        updatedAt: createdAt,
        isTechnicallyComplex: COMPLEX_SUBCATS.has(subSlug),
      },
    });
    // Prefer a per-product real photo when one exists; fall back to the
    // category placeholder so every product still has at least one image.
    const url = findRealPhoto(product.slug, product.name) ?? imageFor(product.categoryId);
    await db.productImage.create({
      data: { productId: product.id, url, isPrimary: true, sortOrder: 0, alt: product.name },
    });
    // Базовый вариант с stock от 5 до 50
    await db.productVariant.create({
      data: {
        productId: product.id,
        sku: product.sku + "-DEF",
        name: "Стандартная комплектация",
        priceDelta: 0,
        stock: 5 + Math.floor(Math.random() * 46),
        isActive: true,
      },
    });
    created++;
  }
  console.log(`  ✓ ${created} товаров с фото и базовым вариантом`);
}

async function seedReviews() {
  const productList = await db.product.findMany({ select: { id: true } });

  const authors = [
    "Алексей К.", "Мария П.", "Дмитрий Соколов", "Ольга В.", "Иван Петров",
    "Светлана Михайловна", "Андрей Т.", "Екатерина Н.", "Сергей Б.",
    "Наталья Кузьмина", "Артём Фёдоров", "Юлия С.", "Павел Г.", "Антон Р.",
    "Виктор Ильин", "Ирина Морозова", "Денис К.", "Татьяна Жукова",
    "Михаил О.", "Елена Лебедева", "Григорий Н.", "Лариса И.",
    "Виталий Степанов", "Анна Ефимова", "Роман Ц.",
  ];

  const titles = [
    "Отличное качество",
    "Полностью доволен",
    "Рекомендую",
    "Стоит своих денег",
    "Покупкой доволен",
    "Работает идеально",
    "Хорошая вещь",
    "Всё как описано",
    "Отлично подошло для дачи",
    "Радует уже не первый месяц",
    null,
    null,
  ];

  const contents = [
    "Заказал, привезли быстро. Упаковано аккуратно, в работе всё нравится. Соотношение цены и качества — на пять.",
    "Брал для дачи в Уссурийске. Работает уверенно, ничего не люфтит, не греется. За свою цену — топ.",
    "Пользуюсь уже второй месяц. Никаких нареканий, всё надёжно. Доставили в срок до Хабаровска.",
    "Покупал отцу на участок — он оценил. Понятная инструкция, удобно держать. Берите смело.",
    "Качество на уровне. До этого был аналог другой марки, этот ощутимо приятнее в эксплуатации.",
    "Хорошая сборка, вес адекватный, всё работает с первого включения. Менеджер консультировал по делу.",
    "Привезли в Находку быстрее, чем обещали. Распаковал, проверил — комплект полный, всё ок.",
    "Купил по скидке, попал удачно. По функциям всё, что нужно. Без переплаты за бренд.",
    "На своём участке использую активно — справляется. Шум средний, расход топлива тоже.",
    "Отличная техника, ставлю максимум. Поддержка ИП Воронцовой ответила на все вопросы по гарантии.",
    "Заказывал из Лучегорска. Самовывоз — забрал лично, всё проверил, претензий нет. Спасибо.",
    "Жена попросила купить — теперь сам пользуюсь. Удобно, без сложностей. Рекомендую соседям по СНТ.",
    "Работает как часы. Запчасти в наличии, гарантия от производителя — это плюс.",
    "Брал по совету знакомого — не разочаровался. Через пару недель эксплуатации всё работает чётко.",
    "Хорошо подошло под мои задачи на участке. Цена честная, доставка по ДВ оперативная.",
    "Всё хорошо: пришло целое, в работе нареканий нет. С таким инструментом приятно возиться в саду.",
    "Покупал второй раз — теперь жене. Оба довольны. Магазин проверенный, привозят быстро.",
    "Отличный выбор для дачника. Качество чувствуется. Спасибо за подробную консультацию по подбору.",
  ];

  // 80% 5★ + 20% 4★ → average ≈ 4.8 (always ≥ 4.6 with int ratings 1-5).
  function pickRating(): number {
    return Math.random() < 0.8 ? 5 : 4;
  }

  function pickFrom<T>(arr: T[]): T {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  // Random date within the last 180 days.
  const now = Date.now();
  const SIX_MONTHS_MS = 1000 * 60 * 60 * 24 * 180;
  function randomDate() {
    return new Date(now - Math.random() * SIX_MONTHS_MS);
  }

  let totalReviews = 0;
  for (const p of productList) {
    const reviewCount = 3 + Math.floor(Math.random() * 6); // 3-8 per product
    let sum = 0;
    const usedAuthors = new Set<string>();
    for (let i = 0; i < reviewCount; i++) {
      let author = pickFrom(authors);
      let safety = 5;
      while (usedAuthors.has(author) && safety > 0) {
        author = pickFrom(authors);
        safety--;
      }
      usedAuthors.add(author);
      const rating = pickRating();
      sum += rating;
      await db.review.create({
        data: {
          productId: p.id,
          authorName: author,
          rating,
          title: pickFrom(titles),
          content: pickFrom(contents),
          isApproved: true,
          createdAt: randomDate(),
        },
      });
    }
    await db.product.update({
      where: { id: p.id },
      data: {
        ratingAvg: Math.round((sum / reviewCount) * 10) / 10,
        ratingCount: reviewCount,
      },
    });
    totalReviews += reviewCount;
  }

  console.log(`  ✓ ${totalReviews} отзывов на ${productList.length} товаров`);
}

async function seedUsers() {
  const adminPassword = await bcrypt.hash("admin123", 10);
  const customerPassword = await bcrypt.hash("customer123", 10);

  const admin = await db.user.create({
    data: {
      email: "admin@vorontsova-agro.ru",
      name: "Мария Воронцова",
      role: "ADMIN",
      passwordHash: adminPassword,
      emailVerified: new Date(),
      phone: "+7 (423) 200-30-40",
    },
  });
  const customer = await db.user.create({
    data: {
      email: "customer@example.com",
      name: "Иван Тестовый",
      role: "CUSTOMER",
      passwordHash: customerPassword,
      emailVerified: new Date(),
      phone: "+7 (914) 700-12-34",
    },
  });

  console.log(`  ✓ Пользователи созданы:`);
  console.log(`    admin@vorontsova-agro.ru / admin123 (ADMIN)`);
  console.log(`    customer@example.com / customer123 (CUSTOMER)`);
  return { admin, customer };
}

async function seedCoupons() {
  await db.coupon.createMany({
    data: [
      {
        code: "WELCOME10",
        type: "PERCENT",
        value: 10,
        minOrderTotal: rub(5_000),
        maxDiscount: rub(3_000),
        // Welcome promo — single-use per account so a fresh signup can't
        // re-apply it across multiple orders. Global usageLimit stays null
        // (any number of new customers can claim).
        perUserLimit: 1,
        description: "Скидка 10% для новых клиентов (до 3 000 ₽). Один раз на аккаунт.",
        isActive: true,
      },
      {
        code: "DV2026",
        type: "FIXED",
        value: rub(500),
        minOrderTotal: rub(3_000),
        description: "Скидка 500 ₽ при покупке от 3000 ₽ (Дальний Восток)",
        isActive: true,
      },
    ],
  });
  console.log(`  ✓ 2 промокода: WELCOME10, DV2026`);
}

async function seedSettings() {
  const settings = [
    ["site.title", "Воронцова Агро — садовый и сельхозинструмент во Владивостоке"],
    [
      "site.description",
      "Интернет-магазин ИП Воронцова М.С., г. Владивосток. Садовая техника, инструмент, удобрения, теплицы. Доставка по Дальнему Востоку.",
    ],
    ["contacts.phone", "+7 (423) 200-30-40"],
    ["contacts.email", "shop@vorontsova-agro.ru"],
    ["contacts.address", "г. Владивосток, ул. Светланская, 83 (офис и склад)"],
    ["contacts.legalAddress", "Приморский край, Пожарский р-н, пос. Лучегорск"],
    ["contacts.workingHours", "Пн-Пт 9:00-19:00, Сб 10:00-16:00"],
    ["contacts.deliveryRegions", "Владивосток · Уссурийск · Находка · Артём · Спасск-Дальний · Лучегорск · Бикин · Хабаровск"],
    ["legal.inn", "252600398698"],
    ["legal.ogrnip", "322253600068087"],
    ["legal.fullName", "Индивидуальный предприниматель Воронцова Мария Сергеевна"],
    ["delivery.freeFrom", String(rub(5_000))],
    ["delivery.cdekRate", String(rub(450))],
    ["delivery.courierRate", String(rub(390))],
  ];
  for (const [key, value] of settings) await db.setting.create({ data: { key, value } });
  console.log(`  ✓ ${settings.length} настроек сайта`);
}

async function seedPages() {
  const pages = [
    {
      slug: "about",
      title: "О магазине",
      content:
        "Воронцова Агро — интернет-магазин садового и сельхозинструмента, основанный ИП Воронцовой М.С. в 2022 году в г. Владивосток. Мы поставляем технику и инструмент для дачников, фермеров и владельцев частных домов на Дальнем Востоке: Приморский и Хабаровский край, Амурская область. Подобрать товар поможет каталог с фильтрами, оформить заказ — за 3 минуты.",
    },
    {
      slug: "delivery",
      title: "Доставка и оплата",
      content:
        "Доставка по Владивостоку и Приморскому краю — курьером (от 390 ₽) или самовывоз из 4 пунктов. По Дальнему Востоку (Хабаровск, Уссурийск, Находка, Лучегорск, Бикин и др.) — СДЭК, ТК, Почта России. Оплата: ЮKassa (карты МИР, Visa, MasterCard, СБП), наличные при получении, безналичный перевод.",
    },
    {
      slug: "warranty",
      title: "Гарантия и возврат",
      content:
        "Гарантия производителя действует на всю технику. Возврат товара надлежащего качества в течение 14 дней (для физлиц) согласно ст. 26.1 Закона «О защите прав потребителей». Для возврата свяжитесь с менеджером по телефону +7 (423) 200-30-40.",
    },
    {
      slug: "privacy",
      title: "Политика обработки персональных данных",
      content:
        `1. Общие положения
Настоящая Политика разработана в соответствии с Федеральным законом от 27.07.2006 № 152-ФЗ «О персональных данных», Постановлением Правительства РФ от 01.11.2012 № 1119, Приказом Роскомнадзора от 24.02.2021 № 18.

2. Оператор персональных данных
Индивидуальный предприниматель Воронцова Мария Сергеевна.
ИНН: 252600398698, ОГРНИП: 322253600068087.
Юридический адрес: Приморский край, Пожарский район, пос. Лучегорск.
Фактический адрес: г. Владивосток, ул. Светланская, 83.
Электронная почта: shop@vorontsova-agro.ru. Телефон: +7 (423) 200-30-40.

3. Цели обработки персональных данных
а) оформление, обработка и доставка заказов;
б) идентификация пользователя в личном кабинете;
в) информирование о статусе заказа (электронная почта, SMS, мессенджеры);
г) обработка платежей через ЮKassa и иные платёжные системы;
д) ответы на запросы и обращения пользователей;
е) исполнение требований законодательства РФ (54-ФЗ, налоговое право).

4. Перечень обрабатываемых персональных данных
а) фамилия, имя, отчество;
б) адрес электронной почты;
в) номер контактного телефона;
г) почтовый адрес доставки;
д) сведения о заказах и платежах;
е) IP-адрес, файлы cookies, данные устройства (для аналитики и безопасности).

5. Правовые основания обработки
а) согласие субъекта персональных данных (п. 1 ч. 1 ст. 6 152-ФЗ);
б) исполнение договора розничной купли-продажи (п. 5 ч. 1 ст. 6);
в) выполнение возложенных законодательством обязанностей (п. 2 ч. 1 ст. 6).

6. Сроки обработки и хранения
Обработка осуществляется до достижения целей либо до отзыва согласия. Сведения о заказах хранятся в соответствии со ст. 23 НК РФ и 402-ФЗ — не менее 5 лет. После истечения срока данные подлежат уничтожению или обезличиванию.

7. Передача персональных данных третьим лицам
Оператор передаёт персональные данные следующим категориям получателей исключительно в объёме, необходимом для исполнения договора:
а) службы доставки (СДЭК, Почта России, ТК «Деловые линии», ПЭК) — для доставки заказа;
б) АО «ЮKassa» (ИНН 7704270863) — для проведения платежа;
в) налоговые и контролирующие органы — по требованию законодательства.
Трансграничная передача персональных данных не осуществляется.

8. Защита персональных данных
Оператор применяет правовые, организационные и технические меры в соответствии с ПП РФ № 1119: ограничение доступа, шифрование канала (HTTPS), хеширование паролей, регулярное резервное копирование, журналирование операций, разграничение прав доступа сотрудников.

9. Права субъекта персональных данных
Пользователь вправе:
а) получить информацию об обработке своих данных (ст. 14 152-ФЗ);
б) требовать уточнения, блокирования или уничтожения некорректных или неактуальных данных (ст. 14, 21);
в) отозвать согласие на обработку (ч. 2 ст. 9);
г) обжаловать действия оператора в Роскомнадзоре или в суде.
Запросы направляются на shop@vorontsova-agro.ru с приложением документа, удостоверяющего личность.

10. Использование cookies
Сайт использует cookies для авторизации, поддержания корзины, аналитики посещений. Пользователь вправе отключить cookies в настройках браузера; функциональность некоторых разделов при этом может быть ограничена.

11. Изменения политики
Оператор вправе вносить изменения в настоящую Политику. Актуальная редакция размещается на странице vorontsova-agro.ru/privacy. Дата последнего обновления: 02 мая 2026 года.`,
    },
    {
      slug: "offer",
      title: "Публичная оферта",
      content:
        `1. Общие положения
Настоящий документ является публичной офертой Индивидуального предпринимателя Воронцовой Марии Сергеевны (ИНН 252600398698, ОГРНИП 322253600068087, далее — «Продавец»), адресованной любому дееспособному физическому или юридическому лицу (далее — «Покупатель»), в соответствии со ст. 435, 437 Гражданского кодекса РФ.

2. Предмет договора
Продавец обязуется передать Покупателю товары, представленные в каталоге интернет-магазина vorontsova-agro.ru, а Покупатель обязуется принять и оплатить эти товары на условиях настоящей оферты.

3. Акцепт оферты
Акцептом оферты признаётся оформление заказа Покупателем на сайте и оплата товара одним из способов, указанных в разделе «Доставка и оплата». С момента акцепта между Продавцом и Покупателем заключается договор розничной купли-продажи (Закон РФ от 07.02.1992 № 2300-1 «О защите прав потребителей», ст. 26.1).

4. Цена и порядок оплаты
Цены указаны в российских рублях с учётом НДС (если применимо) и не включают стоимость доставки. Цена товара действительна на момент оформления заказа. Оплата возможна банковскими картами через ЮKassa, через систему быстрых платежей (СБП), наличными при получении, безналичным переводом для юрлиц.

5. Доставка
Способы и стоимость доставки описаны в разделе «Доставка и оплата». Право собственности на товар и риск его случайной гибели переходят к Покупателю в момент передачи товара Покупателю или транспортной компании.

6. Возврат товара
Покупатель вправе отказаться от товара в любое время до его передачи, а после передачи — в течение семи дней (ст. 26.1 Закона «О защите прав потребителей») при сохранении товарного вида и потребительских свойств. Возврат денежных средств осуществляется в течение 10 дней с момента предъявления соответствующего требования.

7. Гарантия
На все товары распространяется гарантия производителя в соответствии с гарантийным талоном. При обнаружении недостатков товара в течение гарантийного срока Покупатель вправе требовать замены, безвозмездного устранения недостатков либо возврата уплаченной суммы.

8. Ответственность сторон
Стороны несут ответственность в соответствии с законодательством РФ. Продавец не несёт ответственности за ущерб, возникший по причине неправильной эксплуатации Покупателем приобретённого товара.

9. Заключительные положения
Все споры решаются путём переговоров; при недостижении согласия — в суде по месту нахождения Продавца. Настоящая оферта действует с момента публикации на сайте до её отзыва Продавцом.

Дата последнего обновления оферты: 02 мая 2026 года.`,
    },
  ];
  for (const p of pages) await db.page.create({ data: p });
  console.log(`  ✓ ${pages.length} статических страниц`);
}

async function seedCannedResponses() {
  const responses = [
    { slot: 1, label: "Приветствие", body: "Здравствуйте! Спасибо за обращение в Воронцова Агро. Сейчас разберусь с вашим вопросом." },
    { slot: 2, label: "Запрос номера заказа", body: "Подскажите, пожалуйста, номер заказа в формате VA-2026-XXXXX — посмотрю детали." },
    { slot: 3, label: "Передан в доставку", body: "Заказ передан в курьерскую службу. Трек-номер появится в личном кабинете в течение часа." },
    { slot: 4, label: "Готов к выдаче", body: "Заказ ждёт вас в пункте выдачи. Приходите с паспортом и номером заказа." },
    { slot: 5, label: "Возврат — инструкция", body: "Для возврата оформите заявку через личный кабинет или ответьте сюда — вышлем форму. Срок — 14 дней с даты получения." },
    { slot: 6, label: "Гарантийный случай", body: "Опишите неисправность и приложите фото — мы проконсультируемся с сервис-центром производителя и вернёмся с решением." },
    { slot: 7, label: "Оптовый запрос", body: "По оптовым заказам работаем напрямую. Напишите количество, артикулы и реквизиты — менеджер пришлёт коммерческое предложение." },
    { slot: 8, label: "Сроки доставки", body: "По Дальнему Востоку — 1–3 дня, в Москву и СПб — 7–10 дней через СДЭК. Точный срок появится при оформлении заказа после выбора города." },
    { slot: 9, label: "Закрытие тикета", body: "Если больше вопросов нет — пометим обращение как решённое. Возвращайтесь, если что-то понадобится!" },
  ];
  for (const r of responses) {
    await db.cannedResponse.create({
      data: { slot: r.slot, label: r.label, body: r.body, sortOrder: r.slot },
    });
  }
  console.log(`  ✓ ${responses.length} заготовок ответов в поддержке`);
}

async function seedDemoOrders(admin: { id: string }, customer: { id: string }) {
  const products = await db.product.findMany({ take: 6, include: { variants: true } });
  if (products.length === 0) return;

  const ru = "RU";
  const customerAddress = await db.address.create({
    data: {
      userId: customer.id,
      fullName: "Иван Тестовый",
      phone: "+7 (914) 700-12-34",
      countryCode: ru,
      cityName: "Владивосток",
      region: "Приморский край",
      street: "ул. Светланская",
      house: "100",
      apartment: "12",
      isDefault: true,
    },
  });

  // Заказ 1: оплачен и в обработке
  const subtotal1 = products[0].basePrice + products[1].basePrice * 2;
  const order1 = await db.order.create({
    data: {
      number: "VA-2026-00001",
      userId: customer.id,
      status: "PROCESSING",
      paymentMethod: "YOOKASSA",
      paymentStatus: "paid",
      paymentId: "yookassa_test_001",
      deliveryMethod: "COURIER",
      deliveryCost: rub(390),
      shippingAddressId: customerAddress.id,
      subtotal: subtotal1,
      discount: 0,
      total: subtotal1 + rub(390),
      paidAt: new Date(),
      items: {
        create: [
          {
            productId: products[0].id,
            variantId: products[0].variants[0]?.id,
            productName: products[0].name,
            productSku: products[0].sku,
            unitPrice: products[0].basePrice,
            quantity: 1,
            totalPrice: products[0].basePrice,
          },
          {
            productId: products[1].id,
            variantId: products[1].variants[0]?.id,
            productName: products[1].name,
            productSku: products[1].sku,
            unitPrice: products[1].basePrice,
            quantity: 2,
            totalPrice: products[1].basePrice * 2,
          },
        ],
      },
    },
  });
  await db.orderStatusHistory.create({
    data: {
      orderId: order1.id,
      status: "PAID",
      comment: "Оплата через ЮKassa",
      changedBy: admin.id,
    },
  });
  await db.orderStatusHistory.create({
    data: {
      orderId: order1.id,
      status: "PROCESSING",
      comment: "Передан в комплектацию",
      changedBy: admin.id,
    },
  });

  // Заказ 2: ожидает оплаты
  const subtotal2 = products[2].basePrice + products[3].basePrice;
  const order2 = await db.order.create({
    data: {
      number: "VA-2026-00002",
      userId: customer.id,
      status: "PENDING",
      paymentMethod: "YOOKASSA",
      paymentStatus: "pending",
      deliveryMethod: "PICKUP",
      deliveryCost: 0,
      shippingAddressId: customerAddress.id,
      subtotal: subtotal2,
      total: subtotal2,
      items: {
        create: [
          {
            productId: products[2].id,
            productName: products[2].name,
            productSku: products[2].sku,
            unitPrice: products[2].basePrice,
            quantity: 1,
            totalPrice: products[2].basePrice,
          },
          {
            productId: products[3].id,
            productName: products[3].name,
            productSku: products[3].sku,
            unitPrice: products[3].basePrice,
            quantity: 1,
            totalPrice: products[3].basePrice,
          },
        ],
      },
    },
  });
  await db.orderStatusHistory.create({
    data: {
      orderId: order2.id,
      status: "PENDING",
      comment: "Заказ создан клиентом",
      changedBy: customer.id,
    },
  });

  // Заказ 3: доставлен
  const subtotal3 = products[4].basePrice;
  const order3 = await db.order.create({
    data: {
      number: "VA-2026-00003",
      userId: customer.id,
      status: "DELIVERED",
      paymentMethod: "CASH",
      paymentStatus: "paid",
      deliveryMethod: "PICKUP",
      deliveryCost: 0,
      shippingAddressId: customerAddress.id,
      subtotal: subtotal3,
      total: subtotal3,
      paidAt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
      shippedAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
      deliveredAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000),
      items: {
        create: [
          {
            productId: products[4].id,
            productName: products[4].name,
            productSku: products[4].sku,
            unitPrice: products[4].basePrice,
            quantity: 1,
            totalPrice: products[4].basePrice,
          },
        ],
      },
    },
  });
  // Walk through the full timeline so the demo order shows a populated
  // history when the customer opens it.
  for (const [i, step] of [
    { status: "PENDING", comment: "Заказ создан клиентом", offsetMs: 8 * 24 * 60 * 60 * 1000 },
    { status: "PAID", comment: "Оплата получена при выдаче", offsetMs: 7 * 24 * 60 * 60 * 1000 },
    { status: "PROCESSING", comment: "Собран на складе", offsetMs: 6 * 24 * 60 * 60 * 1000 },
    { status: "SHIPPED", comment: "Передан клиенту", offsetMs: 5 * 24 * 60 * 60 * 1000 },
    { status: "DELIVERED", comment: "Подтверждено получение", offsetMs: 3 * 24 * 60 * 60 * 1000 },
  ].entries()) {
    await db.orderStatusHistory.create({
      data: {
        orderId: order3.id,
        status: step.status as never,
        comment: step.comment,
        changedBy: i === 0 ? customer.id : admin.id,
        createdAt: new Date(Date.now() - step.offsetMs),
      },
    });
  }

  console.log(`  ✓ 3 демо-заказа`);
}

// ===========================================================================

async function main() {
  console.log("🌱 Старт seed для Alex Shop\n");

  console.log("[1/9] Чистка БД...");
  await clean();

  console.log("[2/9] Валюты...");
  await seedCurrencies();

  console.log("[3/9] Страны и города...");
  await seedCountriesCities();

  console.log("[4/9] Бренды...");
  const brands = await seedBrands();

  console.log("[5/9] Категории...");
  const categories = await seedCategories();

  console.log("[6/9] Товары...");
  await seedProducts(categories, brands);

  console.log("[7/9] Отзывы и рейтинги...");
  await seedReviews();

  console.log("[8/9] Пользователи, купоны, настройки, страницы...");
  const { admin, customer } = await seedUsers();
  await seedCoupons();
  await seedSettings();
  await seedPages();

  console.log("[9/9] Демо-заказы и заготовки ответов...");
  await seedDemoOrders(admin, customer);
  await seedCannedResponses();

  console.log("\n✅ Seed завершён");
}

main()
  .catch((e) => {
    console.error("❌ Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
