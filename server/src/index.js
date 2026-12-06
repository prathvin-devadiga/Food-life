import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env') });

import { connectDB, disconnectDB } from './config/db.js';
import { createApp } from './app.js';
import { seedDemoData } from './seed.js';
import { initChangeStreams, closeChangeStreams } from './services/realtime.js';
import {
  seedReservationTracker,
  releaseStockForDeletedReservation,
} from './services/reservationReconciler.js';
import { startPricingCron, stopPricingCron } from './services/pricingCron.js';

const PORT = Number(process.env.PORT) || 5000;

async function start() {
  const { isDemoMode } = await connectDB();

  if (isDemoMode || process.env.SEED_DEMO === 'true') {
    await seedDemoData();
  }

  await seedReservationTracker();
  await initChangeStreams({
    onReservationDeleted: releaseStockForDeletedReservation,
  });

  startPricingCron();

  const app = createApp();
  const server = app.listen(PORT, () => {
    console.log(`[server] ShelfLife API listening on http://localhost:${PORT}`);
  });

  const shutdown = async () => {
    console.log('\n[server] Shutting down gracefully...');
    stopPricingCron();
    await closeChangeStreams();
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start().catch((err) => {
  console.error('[server] Fatal startup error:', err);
  process.exit(1);
});
