import { Router } from 'express';
import { Item } from '../models/Item.js';
import { Reservation } from '../models/Reservation.js';
import { Donation } from '../models/Donation.js';
import { User } from '../models/User.js';

const router = Router();

// GET /api/impact — platform stats via MongoDB aggregation pipelines
router.get('/', async (req, res, next) => {
  try {
    const [salesAgg, donationsAgg, activeStockAgg, participatingStores] =
      await Promise.all([
        Reservation.aggregate([
          { $match: { status: 'collected' } },
          {
            $lookup: {
              from: 'items',
              localField: 'item',
              foreignField: '_id',
              as: 'itemDoc',
            },
          },
          { $unwind: { path: '$itemDoc', preserveNullAndEmptyArrays: true } },
          {
            $group: {
              _id: null,
              revenueRecovered: {
                $sum: { $multiply: ['$lockedPrice', '$qty'] },
              },
              kgFromSales: {
                $sum: {
                  $multiply: [{ $ifNull: ['$itemDoc.weightKg', 0] }, '$qty'],
                },
              },
              unitsSold: { $sum: '$qty' },
            },
          },
        ]),
        Donation.aggregate([
          {
            $group: {
              _id: null,
              totalBundles: { $sum: 1 },
              offeredBundles: {
                $sum: { $cond: [{ $eq: ['$status', 'offered'] }, 1, 0] },
              },
              claimedBundles: {
                $sum: {
                  $cond: [{ $in: ['$status', ['claimed', 'collected']] }, 1, 0],
                },
              },
              kgFromDonations: {
                $sum: {
                  $cond: [
                    { $in: ['$status', ['claimed', 'collected']] },
                    '$weightKg',
                    0,
                  ],
                },
              },
            },
          },
        ]),
        Item.aggregate([
          { $match: { status: 'active' } },
          {
            $group: {
              _id: null,
              activeItemsCount: { $sum: 1 },
              activeUnits: { $sum: '$quantity' },
            },
          },
        ]),
        User.countDocuments({ role: 'store' }),
      ]);

    const sales = salesAgg[0] || {
      revenueRecovered: 0,
      kgFromSales: 0,
      unitsSold: 0,
    };
    const donations = donationsAgg[0] || {
      totalBundles: 0,
      offeredBundles: 0,
      claimedBundles: 0,
      kgFromDonations: 0,
    };
    const active = activeStockAgg[0] || {
      activeItemsCount: 0,
      activeUnits: 0,
    };

    const kgRescued =
      Math.round((sales.kgFromSales + donations.kgFromDonations) * 100) / 100;
    const mealsEnabled = Math.round(kgRescued / 0.4);
    const revenueRecovered = Math.round(sales.revenueRecovered * 100) / 100;

    res.json({
      kgRescued,
      kgFromSales: Math.round(sales.kgFromSales * 100) / 100,
      kgFromDonations: Math.round(donations.kgFromDonations * 100) / 100,
      mealsEnabled,
      revenueRecovered,
      activeStock: active.activeUnits,
      activeListings: active.activeItemsCount,
      donationBundles: donations.totalBundles,
      offeredBundles: donations.offeredBundles,
      claimedBundles: donations.claimedBundles,
      participatingStores,
      unitsSold: sales.unitsSold,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
