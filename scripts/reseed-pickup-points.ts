// Idempotent reseed of own (OWN) pickup points across major Far East cities.
// Wipes existing OWN points (CDEK / Boxberry rows are untouched — they're
// API-driven) and re-creates the canonical list. Safe in dev. On prod use
// the admin UI for fine edits.

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
const db = new PrismaClient({ adapter });

type Spec = {
  citySlug: string;
  address: string;
  schedule: string;
  phone: string;
  latitude: number;
  longitude: number;
};

const POINTS: Spec[] = [
  // Приморье — opera area
  { citySlug: "vladivostok", address: "ул. Светланская, 83, Владивосток (главный офис и склад)", schedule: "Пн-Пт 9:00-19:00, Сб 10:00-16:00", phone: "+7 (423) 200-30-40", latitude: 43.115, longitude: 131.886 },
  { citySlug: "vladivostok", address: "ул. Народный проспект, 11А, Владивосток", schedule: "Пн-Сб 9:00-20:00", phone: "+7 (423) 200-30-41", latitude: 43.181, longitude: 131.911 },
  { citySlug: "ussuriysk", address: "ул. Некрасова, 47, Уссурийск", schedule: "Пн-Пт 9:00-18:00", phone: "+7 (4234) 35-12-00", latitude: 43.7974, longitude: 131.9514 },
  { citySlug: "nakhodka", address: "Находкинский проспект, 18, Находка", schedule: "Пн-Пт 9:00-18:00", phone: "+7 (4236) 65-40-22", latitude: 42.8284, longitude: 132.8904 },
  { citySlug: "artyom", address: "ул. Кирова, 30, Артём", schedule: "Пн-Сб 10:00-19:00", phone: "+7 (42337) 4-16-32", latitude: 43.349, longitude: 132.211 },
  { citySlug: "bolshoy-kamen", address: "ул. Карла Маркса, 8, Большой Камень", schedule: "Пн-Пт 10:00-18:00", phone: "+7 (42335) 5-10-22", latitude: 43.111, longitude: 132.348 },
  { citySlug: "partizansk", address: "ул. Ленинская, 26, Партизанск", schedule: "Пн-Пт 10:00-18:00", phone: "+7 (42363) 6-30-40", latitude: 43.139, longitude: 133.130 },
  { citySlug: "arseniev", address: "ул. Островского, 15, Арсеньев", schedule: "Пн-Сб 10:00-18:00", phone: "+7 (42361) 4-25-50", latitude: 44.155, longitude: 133.270 },
  { citySlug: "spassk-dalniy", address: "ул. Советская, 90, Спасск-Дальний", schedule: "Пн-Пт 10:00-18:00", phone: "+7 (42352) 2-12-08", latitude: 44.585, longitude: 132.815 },
  { citySlug: "dalnegorsk", address: "пр-кт 50 лет Октября, 122, Дальнегорск", schedule: "Пн-Пт 10:00-18:00", phone: "+7 (42373) 3-11-40", latitude: 44.553, longitude: 135.583 },
  { citySlug: "dalnerechensk", address: "ул. Ленина, 96, Дальнереченск", schedule: "Пн-Пт 10:00-18:00", phone: "+7 (42356) 2-50-60", latitude: 45.927, longitude: 133.731 },
  { citySlug: "lesozavodsk", address: "ул. Калининская, 26, Лесозаводск", schedule: "Пн-Пт 10:00-18:00", phone: "+7 (42355) 2-20-44", latitude: 45.466, longitude: 133.398 },
  { citySlug: "luchegorsk", address: "ул. Энтузиастов, 4, пос. Лучегорск (юр. адрес ИП)", schedule: "Пн-Пт 10:00-18:00", phone: "+7 (42357) 33-2-15", latitude: 46.4892, longitude: 134.2939 },
  // Хабаровский край
  { citySlug: "khabarovsk", address: "ул. Карла Маркса, 96, Хабаровск", schedule: "Пн-Сб 10:00-19:00", phone: "+7 (4212) 75-40-22", latitude: 48.4827, longitude: 135.0838 },
  { citySlug: "khabarovsk", address: "Амурский бульвар, 54, Хабаровск (ТЦ «Энергия»)", schedule: "Пн-Вс 10:00-21:00", phone: "+7 (4212) 75-40-23", latitude: 48.470, longitude: 135.060 },
  { citySlug: "komsomolsk-na-amure", address: "пр-кт Мира, 36, Комсомольск-на-Амуре", schedule: "Пн-Сб 10:00-19:00", phone: "+7 (4217) 53-20-90", latitude: 50.549, longitude: 137.007 },
  { citySlug: "amursk", address: "пр-кт Мира, 22, Амурск", schedule: "Пн-Пт 10:00-18:00", phone: "+7 (42142) 2-50-30", latitude: 50.235, longitude: 136.886 },
  { citySlug: "sovetskaya-gavan", address: "ул. Ленина, 7, Советская Гавань", schedule: "Пн-Пт 10:00-18:00", phone: "+7 (42138) 4-30-22", latitude: 48.973, longitude: 140.290 },
  { citySlug: "bikin", address: "ул. Дзержинского, 7, Бикин", schedule: "Пн-Пт 10:00-18:00", phone: "+7 (42155) 2-15-22", latitude: 46.819, longitude: 134.260 },
  // Амурская область
  { citySlug: "blagoveshchensk", address: "ул. Зейская, 173, Благовещенск", schedule: "Пн-Сб 10:00-19:00", phone: "+7 (4162) 51-20-30", latitude: 50.290, longitude: 127.527 },
  { citySlug: "svobodny", address: "ул. Кирова, 70, Свободный", schedule: "Пн-Пт 10:00-18:00", phone: "+7 (41643) 5-22-10", latitude: 51.385, longitude: 128.131 },
  { citySlug: "belogorsk-amur", address: "ул. Победы, 73, Белогорск", schedule: "Пн-Пт 10:00-18:00", phone: "+7 (41641) 5-12-30", latitude: 50.917, longitude: 128.476 },
  { citySlug: "tynda", address: "ул. Красная Пресня, 39, Тында", schedule: "Пн-Пт 10:00-18:00", phone: "+7 (41656) 4-15-50", latitude: 55.156, longitude: 124.738 },
  // ЕАО
  { citySlug: "birobidzhan", address: "пр-кт 60-летия СССР, 10, Биробиджан", schedule: "Пн-Пт 10:00-18:00", phone: "+7 (42622) 2-25-30", latitude: 48.795, longitude: 132.924 },
  // Сахалин
  { citySlug: "yuzhno-sakhalinsk", address: "пр-кт Мира, 80, Южно-Сахалинск", schedule: "Пн-Сб 10:00-19:00", phone: "+7 (4242) 72-30-50", latitude: 46.959, longitude: 142.738 },
  { citySlug: "kholmsk", address: "ул. Советская, 84, Холмск", schedule: "Пн-Пт 10:00-18:00", phone: "+7 (42433) 5-20-12", latitude: 47.041, longitude: 142.043 },
  { citySlug: "korsakov", address: "ул. Корсаковская, 26, Корсаков", schedule: "Пн-Пт 10:00-18:00", phone: "+7 (42435) 4-12-30", latitude: 46.633, longitude: 142.778 },
  // Камчатка
  { citySlug: "petropavlovsk-kamchatskiy", address: "ул. Ленинская, 38, Петропавловск-Камчатский", schedule: "Пн-Пт 10:00-18:00", phone: "+7 (4152) 30-22-50", latitude: 53.024, longitude: 158.643 },
  // Магадан
  { citySlug: "magadan", address: "пр-кт Карла Маркса, 60, Магадан", schedule: "Пн-Пт 10:00-18:00", phone: "+7 (4132) 60-30-22", latitude: 59.564, longitude: 150.808 },
  // Якутия
  { citySlug: "yakutsk", address: "пр-кт Ленина, 17, Якутск", schedule: "Пн-Сб 10:00-19:00", phone: "+7 (4112) 35-22-44", latitude: 62.028, longitude: 129.732 },
  { citySlug: "neryungri", address: "пр-кт Геологов, 81, Нерюнгри", schedule: "Пн-Пт 10:00-18:00", phone: "+7 (41147) 4-20-30", latitude: 56.659, longitude: 124.717 },
  // Бурятия
  { citySlug: "ulan-ude", address: "ул. Ленина, 51, Улан-Удэ", schedule: "Пн-Сб 10:00-19:00", phone: "+7 (3012) 21-30-50", latitude: 51.834, longitude: 107.584 },
  // Забайкалье
  { citySlug: "chita", address: "ул. Ленина, 88, Чита", schedule: "Пн-Сб 10:00-19:00", phone: "+7 (3022) 35-20-40", latitude: 52.034, longitude: 113.499 },
];

async function main() {
  // Wipe OWN-source points only — leave any cached CDEK/Boxberry rows alone.
  const before = await db.pickupPoint.count({ where: { source: "OWN" } });
  await db.pickupPoint.deleteMany({ where: { source: "OWN" } });

  // Resolve city ids in one query.
  const slugs = [...new Set(POINTS.map((p) => p.citySlug))];
  const cities = await db.city.findMany({
    where: { slug: { in: slugs } },
    select: { id: true, slug: true },
  });
  const idBySlug = new Map(cities.map((c) => [c.slug, c.id]));

  let inserted = 0;
  for (const p of POINTS) {
    const cityId = idBySlug.get(p.citySlug);
    if (!cityId) {
      console.warn(`  ! city not found: ${p.citySlug}`);
      continue;
    }
    await db.pickupPoint.create({
      data: {
        cityId,
        source: "OWN",
        address: p.address,
        schedule: p.schedule,
        phone: p.phone,
        latitude: p.latitude,
        longitude: p.longitude,
        isActive: true,
      },
    });
    inserted += 1;
  }

  // Mark hasPickup on cities with at least one OWN point so the city model
  // stays consistent (used in checkout to show / hide PICKUP method).
  await db.city.updateMany({
    where: { slug: { in: slugs } },
    data: { hasPickup: true },
  });
  console.log(
    `Removed ${before} OWN points; inserted ${inserted} across ${slugs.length} FE cities.`
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
