/**
 * Clamp a numeric value to [min, max].
 */
export function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

/**
 * Compute dynamic decayed price for an item at a given timestamp.
 *
 * Formula:
 *   elapsed = clamp((now - listedAt) / (expiryAt - listedAt), 0, 1)
 *   discount = Math.min(floorDiscountPct, elapsed * 100)
 *   currentPrice = Math.max(minPrice, originalPrice * (1 - discount / 100))
 */
export function computeDynamicPrice({
  originalPrice,
  minPrice,
  floorDiscountPct = 80,
  listedAt,
  expiryAt,
  now = new Date(),
}) {
  const listedMs = new Date(listedAt).getTime();
  const expiryMs = new Date(expiryAt).getTime();
  const nowMs = new Date(now).getTime();

  const duration = expiryMs - listedMs;
  const elapsed = duration <= 0 ? 1 : clamp((nowMs - listedMs) / duration, 0, 1);
  const discount = Math.min(floorDiscountPct, elapsed * 100);
  const rawPrice = originalPrice * (1 - discount / 100);
  const boundedPrice = Math.max(minPrice, rawPrice);

  return Math.max(minPrice, Math.round(boundedPrice * 100) / 100);
}

/**
 * Compute full pricing metadata including current discount percentage.
 */
export function computePriceSnapshot(params) {
  const currentPrice = computeDynamicPrice(params);
  const originalPrice = params.originalPrice;
  const discountPct =
    originalPrice > 0
      ? Math.round(((originalPrice - currentPrice) / originalPrice) * 100)
      : 0;

  return { currentPrice, discountPct };
}
