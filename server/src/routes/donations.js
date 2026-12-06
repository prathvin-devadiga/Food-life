import { Router } from 'express';
import mongoose from 'mongoose';
import { Donation } from '../models/Donation.js';
import { requireAuth, allow } from '../middleware/auth.js';
import { emitRealtimeEvent } from '../services/realtime.js';

const router = Router();

// GET /api/donations/available — NGO sees all offered donation bundles
router.get('/available', requireAuth, allow('ngo'), async (req, res, next) => {
  try {
    const donations = await Donation.find({ status: 'offered' })
      .populate('item', 'name category unit weightKg expiryAt originalPrice')
      .populate('store', 'name organization location')
      .sort({ createdAt: -1 })
      .lean();
    res.json({ donations });
  } catch (err) {
    next(err);
  }
});

// GET /api/donations/mine — NGO sees bundles it has claimed
router.get('/mine', requireAuth, allow('ngo'), async (req, res, next) => {
  try {
    const donations = await Donation.find({ ngo: req.user._id })
      .populate('item', 'name category unit weightKg expiryAt originalPrice')
      .populate('store', 'name organization location')
      .sort({ claimedAt: -1 })
      .lean();
    res.json({ donations });
  } catch (err) {
    next(err);
  }
});

// GET /api/donations/store — store sees its donation history
router.get('/store', requireAuth, allow('store'), async (req, res, next) => {
  try {
    const donations = await Donation.find({ store: req.user._id })
      .populate('item', 'name category unit weightKg expiryAt')
      .populate('ngo', 'name organization')
      .sort({ createdAt: -1 })
      .lean();
    res.json({ donations });
  } catch (err) {
    next(err);
  }
});

// POST /api/donations/:id/claim — NGO atomically claims an offered bundle (409 if already claimed)
router.post('/:id/claim', requireAuth, allow('ngo'), async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid donation ID' });
    }

    const claimed = await Donation.findOneAndUpdate(
      { _id: id, status: 'offered' },
      {
        $set: {
          status: 'claimed',
          ngo: req.user._id,
          claimedAt: new Date(),
        },
      },
      { new: true }
    )
      .populate('item', 'name category unit weightKg expiryAt originalPrice')
      .populate('store', 'name organization location')
      .populate('ngo', 'name organization');

    if (!claimed) {
      const existing = await Donation.findById(id).lean();
      if (!existing) {
        return res.status(404).json({ message: 'Donation bundle not found' });
      }
      return res
        .status(409)
        .json({ message: 'Donation bundle has already been claimed' });
    }

    emitRealtimeEvent({
      type: 'donation_update',
      donationId: String(claimed._id),
      status: claimed.status,
      at: new Date().toISOString(),
    });

    res.json({ donation: claimed });
  } catch (err) {
    next(err);
  }
});

export default router;
