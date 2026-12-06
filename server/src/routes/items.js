import { Router } from 'express';
import mongoose from 'mongoose';
import crypto from 'node:crypto';
import { Item } from '../models/Item.js';
import { Reservation } from '../models/Reservation.js';
import { requireAuth, allow } from '../middleware/auth.js';
import { computeDynamicPrice } from '../utils/pricing.js';
import { emitRealtimeEvent } from '../services/realtime.js';
import { trackReservation } from '../services/reservationReconciler.js';

const router = Router();

const VALID_CATEGORIES = ['Bakery', 'Dairy', 'Produce', 'Packaged', 'Ready meals'];

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// GET /api/items — list active/donation items with category, search, and optional lat/lng geo-sort
router.get('/', async (req, res, next) => {
  try {
    const { category, search, lat, lng, status } = req.query;
    const filter = {};

    if (status && ['active', 'donation'].includes(status)) {
      filter.status = status;
    } else {
      filter.status = { $in: ['active', 'donation'] };
    }

    if (category && category !== 'All') {
      if (!VALID_CATEGORIES.includes(category)) {
        return res.status(400).json({ message: 'Invalid category filter' });
      }
      filter.category = category;
    }

    if (search && String(search).trim()) {
      const regex = new RegExp(escapeRegex(String(search).trim()), 'i');
      filter.name = regex;
    }

    const parsedLat = lat !== undefined ? Number(lat) : NaN;
    const parsedLng = lng !== undefined ? Number(lng) : NaN;
    const useGeo = Number.isFinite(parsedLat) && Number.isFinite(parsedLng);

    if (useGeo) {
      filter.location = {
        $near: {
          $geometry: {
            type: 'Point',
            coordinates: [parsedLng, parsedLat],
          },
        },
      };
    }

    let query = Item.find(filter).populate('store', 'name organization location');
    if (!useGeo) {
      query = query.sort({ expiryAt: 1 });
    }

    const items = await query.lean();
    const now = new Date();

    // Ensure displayed currentPrice reflects exact current time
    const enriched = items.map((item) => {
      if (item.status === 'active') {
        const livePrice = computeDynamicPrice({
          originalPrice: item.originalPrice,
          minPrice: item.minPrice,
          floorDiscountPct: item.floorDiscountPct,
          listedAt: item.listedAt,
          expiryAt: item.expiryAt,
          now,
        });
        return { ...item, currentPrice: livePrice };
      }
      return item;
    });

    res.json({ items: enriched, geoSorted: useGeo });
  } catch (err) {
    next(err);
  }
});

// GET /api/items/:id — item detail including priceHistory
router.get('/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid item ID' });
    }

    const item = await Item.findById(id)
      .populate('store', 'name organization location')
      .lean();
    if (!item) {
      return res.status(404).json({ message: 'Item not found' });
    }

    if (item.status === 'active') {
      item.currentPrice = computeDynamicPrice({
        originalPrice: item.originalPrice,
        minPrice: item.minPrice,
        floorDiscountPct: item.floorDiscountPct,
        listedAt: item.listedAt,
        expiryAt: item.expiryAt,
        now: new Date(),
      });
    }

    res.json({ item });
  } catch (err) {
    next(err);
  }
});

// POST /api/items — store creates listing
router.post('/', requireAuth, allow('store'), async (req, res, next) => {
  try {
    const {
      name,
      category,
      quantity,
      unit,
      weightKg,
      originalPrice,
      minPrice,
      floorDiscountPct = 80,
      expiryAt,
      donationCutoffAt,
      location,
    } = req.body || {};

    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ message: 'Item name is required' });
    }
    if (!VALID_CATEGORIES.includes(category)) {
      return res.status(400).json({
        message: `Category must be one of: ${VALID_CATEGORIES.join(', ')}`,
      });
    }

    const qtyNum = Number(quantity);
    const weightNum = Number(weightKg);
    const origNum = Number(originalPrice);
    const minNum = Number(minPrice);
    const floorNum = Number(floorDiscountPct);

    if (!Number.isInteger(qtyNum) || qtyNum < 1) {
      return res.status(400).json({ message: 'Quantity must be an integer >= 1' });
    }
    if (!Number.isFinite(weightNum) || weightNum <= 0) {
      return res.status(400).json({ message: 'Weight (kg) must be greater than 0' });
    }
    if (!Number.isFinite(origNum) || origNum <= 0) {
      return res.status(400).json({ message: 'Original price must be greater than 0' });
    }
    if (!Number.isFinite(minNum) || minNum < 0) {
      return res.status(400).json({ message: 'Minimum price must be >= 0' });
    }
    if (minNum > origNum) {
      return res
        .status(400)
        .json({ message: 'Minimum price must be less than or equal to original price' });
    }
    if (!Number.isFinite(floorNum) || floorNum < 0 || floorNum > 99) {
      return res
        .status(400)
        .json({ message: 'Floor discount percentage must be between 0 and 99' });
    }

    const now = new Date();
    const expiryDate = new Date(expiryAt);
    const cutoffDate = new Date(donationCutoffAt);

    if (Number.isNaN(expiryDate.getTime()) || expiryDate <= now) {
      return res.status(400).json({ message: 'Expiry time must be in the future' });
    }
    if (Number.isNaN(cutoffDate.getTime())) {
      return res.status(400).json({ message: 'Valid donation cutoff time is required' });
    }
    if (cutoffDate >= expiryDate) {
      return res
        .status(400)
        .json({ message: 'Donation cutoff must be earlier than expiry time' });
    }

    let itemLocation = req.user.location || {
      type: 'Point',
      coordinates: [77.5946, 12.9716],
    };
    if (
      location?.coordinates &&
      Array.isArray(location.coordinates) &&
      location.coordinates.length === 2
    ) {
      const [lng, lat] = location.coordinates.map(Number);
      if (Number.isFinite(lng) && Number.isFinite(lat)) {
        itemLocation = { type: 'Point', coordinates: [lng, lat] };
      }
    }

    const initialPrice = computeDynamicPrice({
      originalPrice: origNum,
      minPrice: minNum,
      floorDiscountPct: floorNum,
      listedAt: now,
      expiryAt: expiryDate,
      now,
    });

    const item = await Item.create({
      store: req.user._id,
      name: name.trim(),
      category,
      quantity: qtyNum,
      unit: typeof unit === 'string' && unit.trim() ? unit.trim() : 'pcs',
      weightKg: weightNum,
      originalPrice: origNum,
      currentPrice: initialPrice,
      minPrice: minNum,
      floorDiscountPct: floorNum,
      listedAt: now,
      expiryAt: expiryDate,
      donationCutoffAt: cutoffDate,
      status: 'active',
      location: itemLocation,
      priceHistory: [{ at: now, price: initialPrice }],
    });

    const populated = await item.populate('store', 'name organization location');

    emitRealtimeEvent({
      type: 'item_update',
      itemId: String(item._id),
      currentPrice: item.currentPrice,
      originalPrice: item.originalPrice,
      quantity: item.quantity,
      status: item.status,
      at: now.toISOString(),
    });

    res.status(201).json({ item: populated });
  } catch (err) {
    next(err);
  }
});

// POST /api/items/:id/reserve — buyer atomically reserves item
router.post('/:id/reserve', requireAuth, allow('buyer'), async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid item ID' });
    }

    const qty = req.body?.qty !== undefined ? Number(req.body.qty) : 1;
    if (!Number.isInteger(qty) || qty < 1) {
      return res.status(400).json({ message: 'Reservation quantity must be an integer >= 1' });
    }

    const now = new Date();

    // Atomic stock decrement: prevents two buyers from reserving the same unit
    const updatedItem = await Item.findOneAndUpdate(
      {
        _id: id,
        status: 'active',
        expiryAt: { $gt: now },
        donationCutoffAt: { $gt: now },
        quantity: { $gte: qty },
      },
      { $inc: { quantity: -qty } },
      { new: true }
    );

    if (!updatedItem) {
      const exists = await Item.findById(id).lean();
      if (!exists) {
        return res.status(404).json({ message: 'Item not found' });
      }
      if (exists.status !== 'active' || exists.donationCutoffAt <= now || exists.expiryAt <= now) {
        return res
          .status(409)
          .json({ message: 'Item is no longer available for purchase' });
      }
      return res.status(409).json({
        message: `Insufficient stock: only ${exists.quantity} ${exists.unit} remaining`,
      });
    }

    // Never trust client price — compute lockedPrice server-side at reservation time
    const lockedPrice = computeDynamicPrice({
      originalPrice: updatedItem.originalPrice,
      minPrice: updatedItem.minPrice,
      floorDiscountPct: updatedItem.floorDiscountPct,
      listedAt: updatedItem.listedAt,
      expiryAt: updatedItem.expiryAt,
      now,
    });

    updatedItem.currentPrice = lockedPrice;
    if (updatedItem.quantity === 0) {
      updatedItem.status = 'sold-out';
    }
    await updatedItem.save();

    const pickupCode = String(crypto.randomInt(1000, 10000));
    const expiresAt = new Date(now.getTime() + 2 * 60 * 60 * 1000);

    const reservation = await Reservation.create({
      item: updatedItem._id,
      buyer: req.user._id,
      store: updatedItem.store,
      qty,
      lockedPrice,
      pickupCode,
      status: 'reserved',
      expiresAt,
    });

    trackReservation(reservation);

    emitRealtimeEvent({
      type: 'item_update',
      itemId: String(updatedItem._id),
      currentPrice: updatedItem.currentPrice,
      originalPrice: updatedItem.originalPrice,
      quantity: updatedItem.quantity,
      status: updatedItem.status,
      at: now.toISOString(),
    });

    const populated = await reservation.populate([
      { path: 'item', select: 'name category unit weightKg originalPrice expiryAt' },
      { path: 'store', select: 'name organization location' },
    ]);

    res.status(201).json({
      reservation: populated,
      pickupCode: reservation.pickupCode,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
