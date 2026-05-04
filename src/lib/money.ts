// Money helpers. Storage: integer kopecks in RUB.

const RU_FORMATTER = new Intl.NumberFormat("ru-RU", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

export function formatPrice(amountInKopecks: number): string {
  const rubles = amountInKopecks / 100;
  // Use NBSP between number and currency symbol so they never split onto two lines.
  return `${RU_FORMATTER.format(Math.round(rubles))} ₽`;
}

export function priceToNumber(amountInKopecks: number): number {
  return amountInKopecks / 100;
}

export function discountPercent(
  basePrice: number,
  comparePrice: number | null
): number | null {
  if (!comparePrice || comparePrice <= basePrice) return null;
  return Math.round(((comparePrice - basePrice) / comparePrice) * 100);
}
