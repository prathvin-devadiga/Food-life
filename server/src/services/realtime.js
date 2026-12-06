import { EventEmitter } from 'node:events';
import { Item } from '../models/Item.js';
import { Donation } from '../models/Donation.js';
import { Reservation } from '../models/Reservation.js';

const bus = new EventEmitter();
bus.setMaxListeners(200);

const sseClients = new Set();
let changeStreamActive = false;
const streamHandles = [];

/**
 * Broadcast an event to all connected SSE clients.
 */
export function broadcastSSE(payload) {
  const data = `data: ${JSON.stringify(payload)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(data);
    } catch {
      sseClients.delete(res);
    }
  }
}

/**
 * Emit an item/price/stock/donation update.
 * When MongoDB Change Streams are active, DB writes already trigger broadcasts,
 * unless forceDirect is true (e.g. heartbeats or custom price_tick summaries).
 */
export function emitRealtimeEvent(payload, { forceDirect = false } = {}) {
  bus.emit('event', payload);
  if (!changeStreamActive || forceDirect) {
    broadcastSSE(payload);
  }
}

/**
 * Register an SSE response stream.
 */
export function addSSEClient(res) {
  sseClients.add(res);
  return () => {
    sseClients.delete(res);
  };
}

/**
 * Attempt to initialize MongoDB Change Streams on Item, Donation, and Reservation.
 * Automatically falls back to in-process EventEmitter when running against standalone MongoDB.
 */
export async function initChangeStreams({ onReservationDeleted } = {}) {
  // Clean up any prior streams
  await closeChangeStreams();
  changeStreamActive = false;

  try {
    const itemStream = Item.watch([], { fullDocument: 'updateLookup' });

    // Trigger early detection of standalone MongoDB ($changeStream requires replica set)
    await new Promise((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          resolve(true);
        }
      }, 250);

      itemStream.once('error', (err) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(err);
        }
      });

      // If stream initializes without immediate error, listen for changes
      itemStream.on('change', (change) => {
        if (change.fullDocument) {
          const doc = change.fullDocument;
          broadcastSSE({
            type: 'item_update',
            itemId: String(doc._id),
            currentPrice: doc.currentPrice,
            originalPrice: doc.originalPrice,
            quantity: doc.quantity,
            status: doc.status,
            at: new Date().toISOString(),
          });
        }
      });
    });

    const donationStream = Donation.watch([], { fullDocument: 'updateLookup' });
    donationStream.on('error', () => {});
    donationStream.on('change', (change) => {
      if (change.fullDocument) {
        broadcastSSE({
          type: 'donation_update',
          donationId: String(change.fullDocument._id),
          status: change.fullDocument.status,
          at: new Date().toISOString(),
        });
      }
    });

    const reservationStream = Reservation.watch();
    reservationStream.on('error', () => {});
    reservationStream.on('change', (change) => {
      if (change.operationType === 'delete' && change.documentKey?._id && onReservationDeleted) {
        onReservationDeleted(String(change.documentKey._id)).catch(() => {});
      }
    });

    streamHandles.push(itemStream, donationStream, reservationStream);
    changeStreamActive = true;
    console.log('[realtime] MongoDB Change Streams active');
  } catch (err) {
    try {
      await closeChangeStreams();
    } catch {
      // ignore cleanup error
    }
    changeStreamActive = false;
    console.log(
      `[realtime] Change Streams unavailable (${err?.codeName || 'standalone Mongo'}); using EventEmitter fallback`
    );
  }
}

export async function closeChangeStreams() {
  while (streamHandles.length > 0) {
    const stream = streamHandles.pop();
    try {
      await stream.close();
    } catch {
      // ignore
    }
  }
  changeStreamActive = false;
}

export function isChangeStreamActive() {
  return changeStreamActive;
}
