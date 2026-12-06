import { Router } from 'express';
import { Item } from '../models/Item.js';
import { requireAuth, allow } from '../middleware/auth.js';

const router = Router();

// GET /api/stores/mine/items — store owner's listings
router.get('/mine/items', requireAuth, allow('store'), async (req, res, next) => {
  try {
    const items = await Item.find({ store: req.user._id })
      .sort({ createdAt: -1 })
      .lean();
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

export default router;
