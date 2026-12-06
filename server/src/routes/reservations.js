import { Router } from 'express';
import mongoose from 'mongoose';
import { Reservation } from '../models/Reservation.js';
import { requireAuth, allow } from '../middleware/auth.js';
import { untrackReservation } from '../services/reservationReconciler.js';

const router = Router();

// GET /api/reservations/mine — buyer's reservations
router.get('/mine', requireAuth, allow('buyer'), async (req, res, next) => {
  try {
    const reservations = await Reservation.find({ buyer: req.user._id })
      .populate('item', 'name category unit weightKg originalPrice expiryAt')
      .populate('store', 'name organization location')
      .sort({ createdAt: -1 })
      .lean();
    res.json({ reservations });
  } catch (err) {
    next(err);
  }
});

// GET /api/reservations/store — incoming reservations for store
router.get('/store', requireAuth, allow('store'), async (req, res, next) => {
  try {
    const reservations = await Reservation.find({ store: req.user._id })
      .populate('item', 'name category unit weightKg originalPrice expiryAt')
      .populate('buyer', 'name email')
      .sort({ createdAt: -1 })
      .lean();

    // Mask pickupCode on uncollected store reservations? Wait: store verifies the code typed by buyer!
    // Sending pickupCode in list could leak it in network tab, though in demo mode store confirms what buyer reads out.
    // Let's omit pickupCode for 'reserved' items on store endpoint so verification is genuine!
    const sanitized = reservations.map((r) => {
      if (r.status === 'reserved') {
        const { pickupCode, ...rest } = r;
        return rest;
      }
      return r;
    });

    res.json({ reservations: sanitized });
  } catch (err) {
    next(err);
  }
});

// POST /api/reservations/:id/confirm — store verifies 4-digit pickupCode
router.post('/:id/confirm', requireAuth, allow('store'), async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid reservation ID' });
    }

    const { pickupCode } = req.body || {};
    if (!pickupCode || typeof pickupCode !== 'string') {
      return res.status(400).json({ message: '4-digit pickup code is required' });
    }

    const reservation = await Reservation.findOne({
      _id: id,
      store: req.user._id,
    });

    if (!reservation) {
      return res.status(404).json({ message: 'Reservation not found for this store' });
    }
    if (reservation.status !== 'reserved') {
      return res
        .status(409)
        .json({ message: `Reservation is already ${reservation.status}` });
    }
    if (reservation.expiresAt <= new Date()) {
      return res.status(410).json({ message: 'Reservation has expired' });
    }
    if (pickupCode.trim() !== reservation.pickupCode) {
      return res.status(400).json({ message: 'Incorrect 4-digit pickup code' });
    }

    reservation.status = 'collected';
    await reservation.save();
    untrackReservation(reservation._id);

    const populated = await reservation.populate([
      { path: 'item', select: 'name category unit weightKg' },
      { path: 'buyer', select: 'name email' },
    ]);

    res.json({ reservation: populated });
  } catch (err) {
    next(err);
  }
});

export default router;
