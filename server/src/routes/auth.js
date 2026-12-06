import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';
import { requireAuth, signToken } from '../middleware/auth.js';

const router = Router();
const VALID_ROLES = ['store', 'buyer', 'ngo'];

router.post('/register', async (req, res, next) => {
  try {
    const { name, email, password, role, organization, location } = req.body || {};

    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ message: 'Name is required' });
    }
    if (!email || typeof email !== 'string' || !email.includes('@')) {
      return res.status(400).json({ message: 'A valid email is required' });
    }
    if (!password || typeof password !== 'string' || password.length < 8) {
      return res
        .status(400)
        .json({ message: 'Password must be at least 8 characters long' });
    }
    if (!role || !VALID_ROLES.includes(role)) {
      return res
        .status(400)
        .json({ message: 'Role must be one of: store, buyer, ngo' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return res
        .status(409)
        .json({ message: 'An account with this email already exists' });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    let geoLocation = { type: 'Point', coordinates: [77.5946, 12.9716] };
    if (
      location?.coordinates &&
      Array.isArray(location.coordinates) &&
      location.coordinates.length === 2
    ) {
      const [lng, lat] = location.coordinates.map(Number);
      if (Number.isFinite(lng) && Number.isFinite(lat)) {
        geoLocation = { type: 'Point', coordinates: [lng, lat] };
      }
    }

    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      passwordHash,
      role,
      organization: typeof organization === 'string' ? organization.trim() : '',
      location: geoLocation,
    });

    const token = signToken(user);
    return res.status(201).json({
      token,
      user: user.toPublicJSON(),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    const user = await User.findOne({ email: String(email).trim().toLowerCase() });
    if (!user) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    const valid = await bcrypt.compare(String(password), user.passwordHash);
    if (!valid) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    const token = signToken(user);
    return res.json({
      token,
      user: user.toPublicJSON(),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user.toPublicJSON() });
});

export default router;
