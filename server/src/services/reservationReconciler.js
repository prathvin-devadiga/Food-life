import { Reservation } from '../models/Reservation.js';
import { Item } from '../models/Item.js';
import { emitRealtimeEvent } from './realtime.js';

// Maps reservationId -> { itemId, qty } for active 'reserved' reservations
const trackedReservations = new Map();

export function trackReservation(reservation) {
  if (!reservation || reservation.status !== 'reserved') return;
  trackedReservations.set(String(reservation._id), {
    itemId: String(reservation.item),
    qty: reservation.qty,
  });
}

export function untrackReservation(reservationId) {
  trackedReservations.delete(String(reservationId));
}

export async function seedReservationTracker() {
  trackedReservations.clear();
  const active = await Reservation.find({ status: 'reserved' })
    .select('_id item qty status')
    .lean();
  for (const r of active) {
    trackedReservations.set(String(r._id), {
      itemId: String(r.item),
      qty: r.qty,
    });
  }
}

/**
 * Restore stock for a single TTL-deleted reservation.
 */
export async function releaseStockForDeletedReservation(reservationId) {
  const entry = trackedReservations.get(String(reservationId));
  if (!entry) return false;
  trackedReservations.delete(String(reservationId));

  const now = new Date();
  const updated = await Item.findByIdAndUpdate(
    entry.itemId,
    { $inc: { quantity: entry.qty } },
    { new: true }
  );

  if (!updated) return false;

  // If item was sold-out and is still within active window, reactivate it
  if (
    updated.status === 'sold-out' &&
    updated.quantity > 0 &&
    updated.expiryAt > now &&
    updated.donationCutoffAt > now
  ) {
    updated.status = 'active';
    await updated.save();
  }

  emitRealtimeEvent({
    type: 'item_update',
    itemId: String(updated._id),
    currentPrice: updated.currentPrice,
    originalPrice: updated.originalPrice,
    quantity: updated.quantity,
    status: updated.status,
    at: now.toISOString(),
  });

  return true;
}

/**
 * Check if any tracked 'reserved' documents were removed by MongoDB's TTL monitor
 * and release their stock back to the corresponding items.
 */
export async function reconcileTTLExpiredReservations() {
  if (trackedReservations.size === 0) return 0;

  const ids = Array.from(trackedReservations.keys());
  const existing = await Reservation.find({ _id: { $in: ids } })
    .select('_id status')
    .lean();

  const existingMap = new Map(existing.map((doc) => [String(doc._id), doc.status]));
  let released = 0;

  for (const id of ids) {
    const status = existingMap.get(id);
    if (!status) {
      // Document was deleted by MongoDB TTL index
      const ok = await releaseStockForDeletedReservation(id);
      if (ok) released += 1;
    } else if (status !== 'reserved') {
      trackedReservations.delete(id);
    }
  }

  return released;
}
