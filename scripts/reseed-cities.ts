// One-off cities reseed — wipes the City table and re-creates it from the
// canonical Far East list in seed.ts. Run with `npx tsx scripts/reseed-cities.ts`.
// Safe in dev. Do NOT run in production unless you're explicitly migrating.
//
// Why a separate script: the main `prisma db seed` re-creates everything
// (users, products, categories…) and would clobber test data. This one
// touches only `City` and its dependent `PickupPoint` rows.

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
const db = new PrismaClient({ adapter });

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

async function main() {
  console.log(`Reseeding ${cities.length} Far East cities…`);

  // Upsert each city by unique slug. Existing rows are updated in place so
  // foreign keys (Order.cityId, PickupPoint.cityId) survive — only attribute
  // changes (lat/lng tweaks, new CDEK codes) flow through.
  for (const c of cities) {
    await db.city.upsert({
      where: { slug: c.slug },
      update: {
        name: c.name,
        region: c.region,
        hasPickup: c.hasPickup,
        cdekCode: c.cdekCode,
        lat: c.lat,
        lng: c.lng,
        isFarEast: c.isFarEast,
        isPopular: c.isPopular,
        population: c.population,
      },
      create: {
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
    });
  }

  // Mark non-FE cities (e.g. Moscow, SPb leftovers from earlier seeds) as
  // hidden so the picker / geo never returns them. We do NOT delete because
  // older orders may still reference them by id.
  const slugSet = new Set(cities.map((c) => c.slug));
  const removed = await db.city.updateMany({
    where: {
      slug: { notIn: [...slugSet] },
      isFarEast: true,
    },
    data: { isFarEast: false },
  });
  console.log(`Demoted ${removed.count} stale FE rows (kept for FK integrity).`);
  console.log("Done.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
