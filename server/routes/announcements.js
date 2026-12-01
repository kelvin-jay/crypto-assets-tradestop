import express from 'express';
import Announcement from '../models/Announcement.js';
import { requireAuth } from '../db/middleware/auth.js';

const router = express.Router();

router.get('/active', requireAuth, async (req, res) => {
  try {
    const now = new Date();
    const audiences = req.user.role === 'admin' ? ['all', 'admins'] : ['all', 'users'];
    const announcements = await Announcement.find({
      active: true,
      targetAudience: { $in: audiences },
      startsAt: { $lte: now },
      $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
    })
      .sort({ priority: -1, createdAt: -1 })
      .limit(20)
      .lean();
    return res.json({ announcements });
  } catch {
    return res.status(500).json({ error: 'Unable to load announcements.' });
  }
});

export default router;
