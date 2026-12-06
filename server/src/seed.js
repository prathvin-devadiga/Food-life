import bcrypt from 'bcryptjs';
import { User } from './models/User.js';
import { Item } from './models/Item.js';
import { Donation } from './models/Donation.js';
import { Reservation } from './models/Reservation.js';
import { computeDynamicPrice } from './utils/pricing.js';

const HOUR_MS = 60 * 60 * 1000;

/**
 * Build a realistic historical priceHistory array from listedAt up to now.
 */
function buildInitialHistory({ originalPrice, minPrice, floorDiscountPct, listedAt, expiryAt, now }) {
  const history = [];
  const steps = 6;
  const startMs = listedAt.getTime();
  const endMs = now.getTime();

  for (let i = 0; i <= steps; i++) {
    const t = new Date(startMs + ((endMs - startMs) * i) / steps);
    history.push({
      at: t,
      price: computeDynamicPrice({
        originalPrice,
        minPrice,
        floorDiscountPct,
        listedAt,
        expiryAt,
        now: t,
      }),
    });
  }
  return history;
}

/**
 * Seed demo data for zero-setup demo mode:
 * - 3 users (store, buyer, ngo) with Demo123! password
 * - 6 active items from the demo store with staggered expiries (4h, 5h, 8h, 10h, 14h, 28h)
 * - 1 pre-existing offered donation bundle (+ 2 historical collected records for rich impact stats)
 */
export async function seedDemoData() {
  const existingUsers = await User.countDocuments();
  if (existingUsers > 0) {
    return;
  }

  const passwordHash = await bcrypt.hash('Demo123!', 10);

  const [storeUser, buyerUser, ngoUser] = await User.create([
    {
      name: 'Maya Lin',
      email: 'store@shelflife.test',
      passwordHash,
      role: 'store',
      organization: 'GreenBasket Neighborhood Grocer',
      location: { type: 'Point', coordinates: [77.5946, 12.9716] },
    },
    {
      name: 'Arjun Patel',
      email: 'buyer@shelflife.test',
      passwordHash,
      role: 'buyer',
      organization: 'Local Resident',
      location: { type: 'Point', coordinates: [77.6012, 12.9752] },
    },
    {
      name: 'Elena Gomez',
      email: 'ngo@shelflife.test',
      passwordHash,
      role: 'ngo',
      organization: 'Community Harvest Food Bank',
      location: { type: 'Point', coordinates: [77.5891, 12.9684] },
    },
  ]);

  const now = new Date();

  // 6 active items with staggered expiries: 4h, 5h, 8h, 10h, 14h, 28h from now
  // Listed earlier so they are visibly mid-decay!
  const itemSpecs = [
    {
      name: 'Artisan Sourdough Boule',
      category: 'Bakery',
      quantity: 8,
      unit: 'loaves',
      weightKg: 0.65,
      originalPrice: 6.5,
      minPrice: 1.5,
      floorDiscountPct: 80,
      listedHoursAgo: 8,
      expiryHoursFromNow: 4,
      cutoffHoursBeforeExpiry: 1.5,
      coordinates: [77.5946, 12.9716],
    },
    {
      name: 'Organic Greek Yogurt Pack',
      category: 'Dairy',
      quantity: 12,
      unit: 'tubs',
      weightKg: 0.5,
      originalPrice: 5.8,
      minPrice: 1.4,
      floorDiscountPct: 80,
      listedHoursAgo: 7,
      expiryHoursFromNow: 5,
      cutoffHoursBeforeExpiry: 1.5,
      coordinates: [77.5951, 12.9721],
    },
    {
      name: 'Heirloom Tomato & Herb Crate',
      category: 'Produce',
      quantity: 10,
      unit: 'boxes',
      weightKg: 1.2,
      originalPrice: 7.2,
      minPrice: 1.8,
      floorDiscountPct: 80,
      listedHoursAgo: 8,
      expiryHoursFromNow: 8,
      cutoffHoursBeforeExpiry: 2,
      coordinates: [77.5938, 12.9709],
    },
    {
      name: 'Roasted Chickpea Grain Bowl',
      category: 'Ready meals',
      quantity: 6,
      unit: 'bowls',
      weightKg: 0.45,
      originalPrice: 9.5,
      minPrice: 2.2,
      floorDiscountPct: 80,
      listedHoursAgo: 6,
      expiryHoursFromNow: 10,
      cutoffHoursBeforeExpiry: 2,
      coordinates: [77.596, 12.973],
    },
    {
      name: 'Cold-Pressed Oat Milk (1L)',
      category: 'Packaged',
      quantity: 14,
      unit: 'cartons',
      weightKg: 1.0,
      originalPrice: 4.5,
      minPrice: 1.0,
      floorDiscountPct: 80,
      listedHoursAgo: 6,
      expiryHoursFromNow: 14,
      cutoffHoursBeforeExpiry: 2,
      coordinates: [77.5942, 12.9713],
    },
    {
      name: 'Multigrain Croissant 4-Pack',
      category: 'Bakery',
      quantity: 9,
      unit: 'packs',
      weightKg: 0.4,
      originalPrice: 8.0,
      minPrice: 1.6,
      floorDiscountPct: 80,
      listedHoursAgo: 4,
      expiryHoursFromNow: 28,
      cutoffHoursBeforeExpiry: 3,
      coordinates: [77.5955, 12.9718],
    },
  ];

  const activeItemsToInsert = itemSpecs.map((spec) => {
    const listedAt = new Date(now.getTime() - spec.listedHoursAgo * HOUR_MS);
    const expiryAt = new Date(now.getTime() + spec.expiryHoursFromNow * HOUR_MS);
    const donationCutoffAt = new Date(
      expiryAt.getTime() - spec.cutoffHoursBeforeExpiry * HOUR_MS
    );

    const currentPrice = computeDynamicPrice({
      originalPrice: spec.originalPrice,
      minPrice: spec.minPrice,
      floorDiscountPct: spec.floorDiscountPct,
      listedAt,
      expiryAt,
      now,
    });

    const priceHistory = buildInitialHistory({
      originalPrice: spec.originalPrice,
      minPrice: spec.minPrice,
      floorDiscountPct: spec.floorDiscountPct,
      listedAt,
      expiryAt,
      now,
    });

    return {
      store: storeUser._id,
      name: spec.name,
      category: spec.category,
      quantity: spec.quantity,
      unit: spec.unit,
      weightKg: spec.weightKg,
      originalPrice: spec.originalPrice,
      currentPrice,
      minPrice: spec.minPrice,
      floorDiscountPct: spec.floorDiscountPct,
      listedAt,
      expiryAt,
      donationCutoffAt,
      status: 'active',
      location: { type: 'Point', coordinates: spec.coordinates },
      priceHistory,
    };
  });

  const createdItems = await Item.insertMany(activeItemsToInsert);

  // 1 pre-existing item already past donation cutoff -> 1 offered donation bundle
  const donationItem = await Item.create({
    store: storeUser._id,
    name: 'Bakery Surplus Pastry Box',
    category: 'Bakery',
    quantity: 10,
    unit: 'boxes',
    weightKg: 0.8,
    originalPrice: 12.0,
    currentPrice: 2.4,
    minPrice: 2.4,
    floorDiscountPct: 80,
    listedAt: new Date(now.getTime() - 12 * HOUR_MS),
    expiryAt: new Date(now.getTime() + 3 * HOUR_MS),
    donationCutoffAt: new Date(now.getTime() - 0.5 * HOUR_MS),
    status: 'donation',
    location: { type: 'Point', coordinates: [77.5946, 12.9716] },
    priceHistory: [
      { at: new Date(now.getTime() - 12 * HOUR_MS), price: 12.0 },
      { at: new Date(now.getTime() - 6 * HOUR_MS), price: 7.2 },
      { at: new Date(now.getTime() - 0.5 * HOUR_MS), price: 2.4 },
    ],
  });

  await Donation.create({
    item: donationItem._id,
    store: storeUser._id,
    ngo: null,
    qty: donationItem.quantity,
    weightKg: Math.round(donationItem.weightKg * donationItem.quantity * 100) / 100,
    status: 'offered',
  });

  // Seed 2 historical collected rescues so the Impact Dashboard tells the story immediately
  await Reservation.create({
    item: createdItems[0]._id,
    buyer: buyerUser._id,
    store: storeUser._id,
    qty: 4,
    lockedPrice: 3.9,
    pickupCode: '4821',
    status: 'collected',
    expiresAt: new Date(now.getTime() + 1 * HOUR_MS),
  });

  await Donation.create({
    item: createdItems[2]._id,
    store: storeUser._id,
    ngo: ngoUser._id,
    qty: 8,
    weightKg: 9.6,
    status: 'claimed',
    claimedAt: new Date(now.getTime() - 2 * HOUR_MS),
  });

  console.log('[seed] Demo users (store/buyer/ngo), 6 active items, and 1 offered donation bundle ready');
}
