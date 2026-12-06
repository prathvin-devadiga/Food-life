import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { createApp } from '../src/app.js';
import { seedDemoData } from '../src/seed.js';
import { runPricingTick } from '../src/services/pricingCron.js';
import { Item } from '../src/models/Item.js';

let app;
let storeToken;
let buyerToken;
let ngoToken;

describe('ShelfLife API Integration Tests', () => {
  before(async () => {
    await connectDB();
    await seedDemoData();
    app = createApp();
  });

  after(async () => {
    await disconnectDB();
  });

  it('GET /api/health returns ok status', async () => {
    const res = await request(app).get('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'ok');
    assert.equal(res.body.dbState, 1);
  });

  it('logs in seeded store, buyer, and ngo users', async () => {
    const [storeRes, buyerRes, ngoRes] = await Promise.all([
      request(app)
        .post('/api/auth/login')
        .send({ email: 'store@shelflife.test', password: 'Demo123!' }),
      request(app)
        .post('/api/auth/login')
        .send({ email: 'buyer@shelflife.test', password: 'Demo123!' }),
      request(app)
        .post('/api/auth/login')
        .send({ email: 'ngo@shelflife.test', password: 'Demo123!' }),
    ]);

    assert.equal(storeRes.status, 200);
    assert.equal(buyerRes.status, 200);
    assert.equal(ngoRes.status, 200);

    storeToken = storeRes.body.token;
    buyerToken = buyerRes.body.token;
    ngoToken = ngoRes.body.token;

    assert.equal(storeRes.body.user.role, 'store');
    assert.equal(buyerRes.body.user.role, 'buyer');
    assert.equal(ngoRes.body.user.role, 'ngo');
  });

  it('enforces role guards on item creation and reservation', async () => {
    const futureExpiry = new Date(Date.now() + 6 * 3600 * 1000).toISOString();
    const futureCutoff = new Date(Date.now() + 4 * 3600 * 1000).toISOString();

    // Buyer cannot create item
    const buyerCreate = await request(app)
      .post('/api/items')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({
        name: 'Forbidden Bread',
        category: 'Bakery',
        quantity: 5,
        unit: 'loaves',
        weightKg: 0.5,
        originalPrice: 5,
        minPrice: 1,
        expiryAt: futureExpiry,
        donationCutoffAt: futureCutoff,
      });
    assert.equal(buyerCreate.status, 403);

    // Get an active item ID
    const listRes = await request(app).get('/api/items?status=active');
    assert.equal(listRes.status, 200);
    assert.ok(listRes.body.items.length >= 6);
    const activeItemId = listRes.body.items[0]._id;

    // Store cannot reserve item
    const storeReserve = await request(app)
      .post(`/api/items/${activeItemId}/reserve`)
      .set('Authorization', `Bearer ${storeToken}`)
      .send({ qty: 1 });
    assert.equal(storeReserve.status, 403);
  });

  it('atomically reserves stock, generates 4-digit pickupCode, and confirms pickup', async () => {
    const futureExpiry = new Date(Date.now() + 5 * 3600 * 1000).toISOString();
    const futureCutoff = new Date(Date.now() + 3 * 3600 * 1000).toISOString();

    const createRes = await request(app)
      .post('/api/items')
      .set('Authorization', `Bearer ${storeToken}`)
      .send({
        name: 'Test Fresh Focaccia',
        category: 'Bakery',
        quantity: 3,
        unit: 'trays',
        weightKg: 0.7,
        originalPrice: 10,
        minPrice: 2,
        expiryAt: futureExpiry,
        donationCutoffAt: futureCutoff,
      });
    assert.equal(createRes.status, 201);
    const itemId = createRes.body.item._id;

    // Buyer reserves 2 units
    const reserveRes = await request(app)
      .post(`/api/items/${itemId}/reserve`)
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ qty: 2 });
    assert.equal(reserveRes.status, 201);
    assert.match(reserveRes.body.pickupCode, /^\d{4}$/);
    const reservationId = reserveRes.body.reservation._id;

    // Attempting to reserve 2 more when only 1 left fails atomically with 409
    const overReserve = await request(app)
      .post(`/api/items/${itemId}/reserve`)
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ qty: 2 });
    assert.equal(overReserve.status, 409);

    // Verify item quantity is 1
    const detailRes = await request(app).get(`/api/items/${itemId}`);
    assert.equal(detailRes.body.item.quantity, 1);

    // Wrong pickup code fails with 400
    const badConfirm = await request(app)
      .post(`/api/reservations/${reservationId}/confirm`)
      .set('Authorization', `Bearer ${storeToken}`)
      .send({ pickupCode: '0000' });
    if (reserveRes.body.pickupCode !== '0000') {
      assert.equal(badConfirm.status, 400);
    }

    // Correct pickup code succeeds
    const goodConfirm = await request(app)
      .post(`/api/reservations/${reservationId}/confirm`)
      .set('Authorization', `Bearer ${storeToken}`)
      .send({ pickupCode: reserveRes.body.pickupCode });
    assert.equal(goodConfirm.status, 200);
    assert.equal(goodConfirm.body.reservation.status, 'collected');
  });

  it('transitions item past donationCutoffAt to NGO board and returns 409 on double claim', async () => {
    const futureExpiry = new Date(Date.now() + 4 * 3600 * 1000);
    const futureCutoff = new Date(Date.now() + 2 * 3600 * 1000);

    const createRes = await request(app)
      .post('/api/items')
      .set('Authorization', `Bearer ${storeToken}`)
      .send({
        name: 'Cron Cutoff Salad Pack',
        category: 'Ready meals',
        quantity: 4,
        unit: 'packs',
        weightKg: 0.5,
        originalPrice: 8,
        minPrice: 2,
        expiryAt: futureExpiry.toISOString(),
        donationCutoffAt: futureCutoff.toISOString(),
      });
    assert.equal(createRes.status, 201);
    const itemId = createRes.body.item._id;

    // Fast-forward item past donationCutoffAt
    await Item.findByIdAndUpdate(itemId, {
      donationCutoffAt: new Date(Date.now() - 60 * 1000),
    });

    await runPricingTick(new Date());

    const availRes = await request(app)
      .get('/api/donations/available')
      .set('Authorization', `Bearer ${ngoToken}`);
    assert.equal(availRes.status, 200);
    const bundle = availRes.body.donations.find((d) => String(d.item?._id) === itemId);
    assert.ok(bundle, 'Expected newly donated bundle on NGO board');
    assert.equal(bundle.qty, 4);
    assert.equal(bundle.weightKg, 2);

    // First claim succeeds
    const firstClaim = await request(app)
      .post(`/api/donations/${bundle._id}/claim`)
      .set('Authorization', `Bearer ${ngoToken}`);
    assert.equal(firstClaim.status, 200);
    assert.equal(firstClaim.body.donation.status, 'claimed');

    // Second claim fails with 409 Conflict
    const secondClaim = await request(app)
      .post(`/api/donations/${bundle._id}/claim`)
      .set('Authorization', `Bearer ${ngoToken}`);
    assert.equal(secondClaim.status, 409);
  });

  it('supports geo-sorted GET /api/items and aggregated GET /api/impact', async () => {
    const geoRes = await request(app).get('/api/items?lat=12.9716&lng=77.5946');
    assert.equal(geoRes.status, 200);
    assert.equal(geoRes.body.geoSorted, true);

    const impactRes = await request(app).get('/api/impact');
    assert.equal(impactRes.status, 200);
    assert.ok(impactRes.body.kgRescued > 0);
    assert.ok(impactRes.body.mealsEnabled > 0);
    assert.ok(impactRes.body.revenueRecovered > 0);
    assert.ok(impactRes.body.participatingStores >= 1);
  });
});
