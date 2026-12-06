import cron from 'node-cron';
import { Item } from '../models/Item.js';
import { Donation } from '../models/Donation.js';
import { computeDynamicPrice } from '../utils/pricing.js';
import { emitRealtimeEvent } from './realtime.js';
import { reconcileTTLExpiredReservations } from './reservationReconciler.js';

let cronTask = null;

/**
 * Execute one pricing and lifecycle tick:
 * 1. Reconcile any TTL-deleted reservations and release stock.
 * 2. Expire items past expiryAt.
 * 3. Mark zero-quantity active items as sold-out.
 * 4. Transition active items past donationCutoffAt into donation bundles.
 * 5. Recalculate dynamic prices for all remaining active items and emit SSE updates.
 */
export async function runPricingTick(now = new Date()) {
  const tickTime = new Date(now);
  await reconcileTTLExpiredReservations();

  // 1. Expire items past expiryAt
  const toExpire = await Item.find({
    status: { $in: ['active', 'donation'] },
    expiryAt: { $lte: tickTime },
  });

  for (const item of toExpire) {
    item.status = 'expired';
    await item.save();
    emitRealtimeEvent({
      type: 'item_update',
      itemId: String(item._id),
      currentPrice: item.currentPrice,
      originalPrice: item.originalPrice,
      quantity: item.quantity,
      status: item.status,
      at: tickTime.toISOString(),
    });
  }

  // 2. Mark zero-quantity active items as sold-out
  const emptyActive = await Item.find({
    status: 'active',
    quantity: { $lte: 0 },
  });

  for (const item of emptyActive) {
    item.status = 'sold-out';
    await item.save();
    emitRealtimeEvent({
      type: 'item_update',
      itemId: String(item._id),
      currentPrice: item.currentPrice,
      originalPrice: item.originalPrice,
      quantity: item.quantity,
      status: item.status,
      at: tickTime.toISOString(),
    });
  }

  // 3. Move active items past donationCutoffAt (with remaining stock) to donation
  const donationCandidates = await Item.find({
    status: 'active',
    donationCutoffAt: { $lte: tickTime },
    expiryAt: { $gt: tickTime },
    quantity: { $gt: 0 },
  });

  for (const candidate of donationCandidates) {
    const transitioned = await Item.findOneAndUpdate(
      { _id: candidate._id, status: 'active', quantity: { $gt: 0 } },
      { $set: { status: 'donation' } },
      { new: true }
    );

    if (transitioned) {
      const existingDonation = await Donation.findOne({ item: transitioned._id });
      if (!existingDonation) {
        const totalWeightKg =
          Math.round(transitioned.weightKg * transitioned.quantity * 100) / 100;
        const donation = await Donation.create({
          item: transitioned._id,
          store: transitioned.store,
          ngo: null,
          qty: transitioned.quantity,
          weightKg: totalWeightKg,
          status: 'offered',
        });

        emitRealtimeEvent({
          type: 'donation_update',
          donationId: String(donation._id),
          itemId: String(transitioned._id),
          status: donation.status,
          at: tickTime.toISOString(),
        });
      }

      emitRealtimeEvent({
        type: 'item_update',
        itemId: String(transitioned._id),
        currentPrice: transitioned.currentPrice,
        originalPrice: transitioned.originalPrice,
        quantity: transitioned.quantity,
        status: transitioned.status,
        at: tickTime.toISOString(),
      });
    }
  }

  // 4. Recalculate currentPrice for all remaining active items
  const activeItems = await Item.find({
    status: 'active',
    expiryAt: { $gt: tickTime },
    donationCutoffAt: { $gt: tickTime },
    quantity: { $gt: 0 },
  });

  for (const item of activeItems) {
    const nextPrice = computeDynamicPrice({
      originalPrice: item.originalPrice,
      minPrice: item.minPrice,
      floorDiscountPct: item.floorDiscountPct,
      listedAt: item.listedAt,
      expiryAt: item.expiryAt,
      now: tickTime,
    });

    item.currentPrice = nextPrice;
    item.priceHistory.push({ at: tickTime, price: nextPrice });
    await item.save();

    emitRealtimeEvent({
      type: 'item_update',
      itemId: String(item._id),
      currentPrice: item.currentPrice,
      originalPrice: item.originalPrice,
      quantity: item.quantity,
      status: item.status,
      at: tickTime.toISOString(),
    });
  }

  return {
    expiredCount: toExpire.length,
    donationCount: donationCandidates.length,
    updatedActiveCount: activeItems.length,
  };
}

export function startPricingCron() {
  if (cronTask) return cronTask;
  cronTask = cron.schedule('* * * * *', () => {
    runPricingTick().catch((err) => {
      console.error('[cron] Error in pricing tick:', err);
    });
  });
  console.log('[cron] Dynamic pricing & donation lifecycle job scheduled (* * * * *)');
  return cronTask;
}

export function stopPricingCron() {
  if (cronTask) {
    cronTask.stop();
    cronTask = null;
  }
}
