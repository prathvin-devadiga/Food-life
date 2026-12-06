import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLIENT_DIST = path.resolve(__dirname, '../../client/dist');

import authRoutes from './routes/auth.js';
import itemRoutes from './routes/items.js';
import storeRoutes from './routes/stores.js';
import reservationRoutes from './routes/reservations.js';
import donationRoutes from './routes/donations.js';
import impactRoutes from './routes/impact.js';
import { addSSEClient, isChangeStreamActive } from './services/realtime.js';
import { isUsingMemoryServer } from './config/db.js';

export function createApp() {
  const app = express();

  app.use(
    cors({
      origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : true,
    })
  );
  app.use(express.json());

  app.get('/api/health', (req, res) => {
    res.json({
      status: 'ok',
      service: 'shelflife-api',
      uptime: Math.round(process.uptime()),
      dbState: mongoose.connection.readyState,
      demoMode: isUsingMemoryServer(),
      changeStreams: isChangeStreamActive(),
    });
  });

  app.get('/api/stream', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    res.write(
      `data: ${JSON.stringify({ type: 'connected', at: new Date().toISOString() })}\n\n`
    );

    const removeClient = addSSEClient(res);
    const keepalive = setInterval(() => {
      try {
        res.write(': keepalive\n\n');
      } catch {
        clearInterval(keepalive);
        removeClient();
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(keepalive);
      removeClient();
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/items', itemRoutes);
  app.use('/api/stores', storeRoutes);
  app.use('/api/reservations', reservationRoutes);
  app.use('/api/donations', donationRoutes);
  app.use('/api/impact', impactRoutes);

  // 404 for unmatched API routes
  app.use('/api/*', (req, res) => {
    res.status(404).json({ message: `Route not found: ${req.method} ${req.originalUrl}` });
  });

  // Serve built React SPA in production when client/dist exists
  if (
    process.env.NODE_ENV === 'production' &&
    fs.existsSync(path.join(CLIENT_DIST, 'index.html'))
  ) {
    app.use(express.static(CLIENT_DIST));
    app.get('*', (req, res) => {
      res.sendFile(path.join(CLIENT_DIST, 'index.html'));
    });
  }

  // Centralized error handler — every error returns { message: "..." }
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err.name === 'ValidationError') {
      const firstMsg = Object.values(err.errors || {})[0]?.message || err.message;
      return res.status(400).json({ message: firstMsg });
    }
    if (err.name === 'CastError') {
      return res.status(400).json({ message: 'Invalid identifier format' });
    }
    if (err.code === 11000) {
      return res.status(409).json({ message: 'Duplicate record already exists' });
    }
    console.error('[api error]', err);
    const status = err.status || 500;
    res.status(status).json({ message: err.message || 'Internal server error' });
  });

  return app;
}
