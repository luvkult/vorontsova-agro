const RU_DATE = new Intl.DateTimeFormat("ru-RU", {
  day: "2-digit",
  month: "long",
  year: "numeric",
});

const RU_DATETIME = new Intl.DateTimeFormat("ru-RU", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

const RU_NUMBER = new Intl.NumberFormat("ru-RU");

export function formatDate(date: Date | string): string {
  return RU_DATE.format(typeof date === "string" ? new Date(date) : date);
}

export function formatDateTime(date: Date | string): string {
  return RU_DATETIME.format(typeof date === "string" ? new Date(date) : date);
}

export function formatNumber(n: number): string {
  return RU_NUMBER.format(n);
}

export function formatWeight(grams: number | null | undefined): string | null {
  if (!grams) return null;
  if (grams >= 1000) return `${(grams / 1000).toFixed(grams % 1000 === 0 ? 0 : 1)} кг`;
  return `${grams} г`;
}

export function formatPhone(phone: string): string {
  const cleaned = phone.replace(/\D/g, "");
  if (cleaned.length === 11 && (cleaned.startsWith("7") || cleaned.startsWith("8"))) {
    const d = cleaned.slice(1);
    return `+7 (${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6, 8)}-${d.slice(8, 10)}`;
  }
  return phone;
}

// Russian noun pluralization for one/few/many forms.
export function pluralize(n: number, [one, few, many]: [string, string, string]): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

export function productsWord(n: number): string {
  return `${formatNumber(n)} ${pluralize(n, ["товар", "товара", "товаров"])}`;
}
