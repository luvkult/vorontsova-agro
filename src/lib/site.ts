export const SITE = {
  name: "Воронцова Агро",
  legalName: "ИП Воронцова Мария Сергеевна",
  inn: "252600398698",
  ogrnip: "322253600068087",
  city: "Владивосток",
  region: "Приморский край",
  address: "г. Владивосток, ул. Светланская, 83 (офис и склад)",
  legalAddress: "Приморский край, Пожарский р-н, пос. Лучегорск",
  phone: "+7 (423) 200-30-40",
  email: "shop@vorontsova-agro.ru",
  workingHours: "Пн-Пт 9:00-19:00, Сб 10:00-16:00",
  deliveryRegions:
    "Владивосток · Уссурийск · Находка · Артём · Спасск-Дальний · Лучегорск · Бикин · Хабаровск",
  description:
    "Интернет-магазин садового и сельхозинструмента ИП Воронцова М.С. Доставка по всему Дальнему Востоку — от Владивостока до Хабаровска.",
  // Live domain. ENV win: NEXT_PUBLIC_APP_URL takes priority so the
  // checkout return_url that ЮKassa gets always points at the actual
  // host (renvix tenant subdomain in dev, custom domain in prod).
  url: (process.env.NEXT_PUBLIC_APP_URL ?? "https://vorontsova-agro.ru").replace(/\/$/, ""),
  freeDeliveryFrom: 5_000_00, // kopecks (5 000 RUB)
  deliveryFlatRub: 390, // own-courier flat rate (RUB)
  // Банковские реквизиты для B2B-инвойсов (paymentMethod=TRANSFER).
  // Подменяются через env переменные на проде. Дефолты — для теста.
  bank: {
    name: process.env.INVOICE_BANK_NAME ?? "АО «АЛЬФА-БАНК»",
    bik: process.env.INVOICE_BANK_BIK ?? "044525593",
    corrAccount: process.env.INVOICE_BANK_CORR_ACCOUNT ?? "30101810200000000593",
    settlementAccount: process.env.INVOICE_BANK_ACCOUNT ?? "40802810500001234567",
  },
  // Public asset URLs used in transactional emails. Resolved via env at
  // runtime so localhost dev and production point to the right host.
  brandLogoUrl: "/brand/logo.png",
  brandColors: {
    cream: "#faf8f4",
    brand: "#1f3d2b",
    brandDark: "#1a3625",
    ochre: "#c8902c",
    foreground: "#1a1a1a",
    muted: "#6b6b65",
    border: "#e3ddd0",
  },
} as const;

export const NAV = {
  // Sub-nav for the desktop header. «Каталог» is intentionally NOT here —
  // it's already the primary CTA (green pill) one row above.
  primary: [
    { href: "/about", label: "О магазине" },
    { href: "/delivery", label: "Доставка" },
    { href: "/warranty", label: "Гарантия" },
    { href: "/contacts", label: "Контакты" },
  ],
  legal: [
    { href: "/privacy", label: "Политика конфиденциальности" },
    { href: "/offer", label: "Публичная оферта" },
    { href: "/warranty", label: "Возврат и обмен" },
  ],
} as const;
