import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { computeDynamicPrice, computePriceSnapshot } from '../src/utils/pricing.js';

describe('Dynamic Pricing Engine', () => {
  const listedAt = new Date('2026-01-01T08:00:00Z');
  const expiryAt = new Date('2026-01-01T18:00:00Z'); // 10-hour window

  it('returns originalPrice at start time (elapsed = 0)', () => {
    const price = computeDynamicPrice({
      originalPrice: 10,
      minPrice: 2,
      floorDiscountPct: 80,
      listedAt,
      expiryAt,
      now: listedAt,
    });
    assert.equal(price, 10);
  });

  it('applies linear 50% discount at midpoint', () => {
    const midpoint = new Date('2026-01-01T13:00:00Z');
    const price = computeDynamicPrice({
      originalPrice: 10,
      minPrice: 2,
      floorDiscountPct: 80,
      listedAt,
      expiryAt,
      now: midpoint,
    });
    assert.equal(price, 5);
  });

  it('clamps to floorDiscountPct and minPrice near expiry', () => {
    // 90% elapsed -> capped at 80% discount => $2.00; also test higher minPrice
    const nearExpiry = new Date('2026-01-01T17:00:00Z');
    const cappedByPct = computeDynamicPrice({
      originalPrice: 10,
      minPrice: 1,
      floorDiscountPct: 80,
      listedAt,
      expiryAt,
      now: nearExpiry,
    });
    assert.equal(cappedByPct, 2);

    const cappedByMinPrice = computeDynamicPrice({
      originalPrice: 10,
      minPrice: 3.5,
      floorDiscountPct: 80,
      listedAt,
      expiryAt,
      now: expiryAt,
    });
    assert.equal(cappedByMinPrice, 3.5);
  });

  it('clamps negative elapsed time (now < listedAt) to 0% discount', () => {
    const beforeListed = new Date('2026-01-01T06:00:00Z');
    const price = computeDynamicPrice({
      originalPrice: 12.5,
      minPrice: 2.5,
      floorDiscountPct: 80,
      listedAt,
      expiryAt,
      now: beforeListed,
    });
    assert.equal(price, 12.5);
  });

  it('computes accurate snapshot discountPct', () => {
    const midpoint = new Date('2026-01-01T13:00:00Z');
    const snap = computePriceSnapshot({
      originalPrice: 10,
      minPrice: 2,
      floorDiscountPct: 80,
      listedAt,
      expiryAt,
      now: midpoint,
    });
    assert.deepEqual(snap, { currentPrice: 5, discountPct: 50 });
  });
});
