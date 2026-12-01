import express from 'express';
import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import { requireAdmin, requireAuth, signUserToken } from '../db/middleware/auth.js';

const router = express.Router();

const normalizeUser = (user) => ({
  uid: user._id.toString(),
  displayName: user.name || '',
  email: user.email,
  role: user.role || 'user',
  emailVerified: Boolean(user.emailVerified),
});

router.post('/register', async (req, res) => {
  try {
    const { email, password, name = '', country = '' } = req.body || {};

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const existing = await User.findOne({ email: email.toLowerCase().trim() });
    if (existing) {
      return res.status(409).json({ error: 'Email is already registered.' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const created = await User.create({
      email: email.toLowerCase().trim(),
      name,
      country,
      passwordHash,
      emailVerified: false,
      provider: 'password',
    });

    return res.status(201).json({ user: normalizeUser(created), token: signUserToken(created) });
  } catch (error) {
    return res.status(500).json({ error: error.message || 'Failed to register user.' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() });
    if (!user || !user.passwordHash) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    if (user.status && user.status !== 'active') {
      return res.status(403).json({ error: 'This account is suspended or locked.' });
    }

    user.lastLoginAt = new Date();
    await user.save();

    return res.json({ user: normalizeUser(user), token: signUserToken(user) });
  } catch (error) {
    return res.status(500).json({ error: error.message || 'Failed to login.' });
  }
});

router.get('/users', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const users = await User.find({})
      .select('name email role emailVerified createdAt')
      .sort({ createdAt: -1 })
      .lean();

    return res.json({
      users: users.map((user) => ({
        uid: user._id.toString(),
        name: user.name || '',
        email: user.email,
        role: user.role || 'user',
        emailVerified: Boolean(user.emailVerified),
        createdAt: user.createdAt,
      })),
    });
  } catch (error) {
    return res.status(500).json({ error: error.message || 'Failed to list users.' });
  }
});

router.post('/google-login', async (req, res) => {
  try {
    const { email, displayName = '' } = req.body || {};
    if (!email) {
      return res.status(400).json({ error: 'Email is required.' });
    }

    const normalizedEmail = email.toLowerCase().trim();
    let user = await User.findOne({ email: normalizedEmail });

    if (!user) {
      user = await User.create({
        email: normalizedEmail,
        name: displayName || normalizedEmail.split('@')[0],
        emailVerified: true,
        provider: 'google',
      });
    } else if (!user.emailVerified) {
      user.emailVerified = true;
      if (!user.name && displayName) {
        user.name = displayName;
      }
      await user.save();
    }

    return res.json({ user: normalizeUser(user), token: signUserToken(user) });
  } catch (error) {
    return res.status(500).json({ error: error.message || 'Google login failed.' });
  }
});

router.post('/verify-email', async (req, res) => {
  try {
    const { uid } = req.body || {};
    if (!uid) {
      return res.status(400).json({ error: 'uid is required.' });
    }

    const user = await User.findById(uid);
    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }

    user.emailVerified = true;
    await user.save();
    return res.json({ user: normalizeUser(user) });
  } catch (error) {
    return res.status(500).json({ error: error.message || 'Failed to verify email.' });
  }
});

router.post('/reset-password-email', async (_req, res) => {
  return res.json({ ok: true, message: 'Password reset request received.' });
});

router.post('/update-profile', async (req, res) => {
  try {
    const { uid, displayName } = req.body || {};
    if (!uid) {
      return res.status(400).json({ error: 'uid is required.' });
    }

    const user = await User.findById(uid);
    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }

    user.name = displayName || user.name;
    await user.save();
    return res.json({ user: normalizeUser(user) });
  } catch (error) {
    return res.status(500).json({ error: error.message || 'Failed to update profile.' });
  }
});

router.post('/change-password', async (req, res) => {
  try {
    const { uid, currentPassword, newPassword } = req.body || {};
    if (!uid || !newPassword) {
      return res.status(400).json({ error: 'uid and newPassword are required.' });
    }

    const user = await User.findById(uid);
    if (!user) {
      return res.status(404).json({ error: 'User not found.' });
    }

    if (user.passwordHash && currentPassword) {
      const valid = await bcrypt.compare(currentPassword, user.passwordHash);
      if (!valid) {
        return res.status(401).json({ error: 'Current password is incorrect.' });
      }
    }

    user.passwordHash = await bcrypt.hash(newPassword, 10);
    await user.save();
    return res.json({ ok: true });
  } catch (error) {
    return res.status(500).json({ error: error.message || 'Failed to update password.' });
  }
});

router.get('/user-by-email', async (req, res) => {
  try {
    const email = String(req.query.email || '')
      .toLowerCase()
      .trim();
    if (!email) {
      return res.status(400).json({ error: 'email is required.' });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.json({ exists: false });
    }

    return res.json({ exists: true, user: normalizeUser(user) });
  } catch (error) {
    return res.status(500).json({ error: error.message || 'Failed to lookup user.' });
  }
});

export default router;
