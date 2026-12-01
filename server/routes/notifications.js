import express from 'express';
import Notification from '../models/Notification.js';
import { requireAuth } from '../db/middleware/auth.js';

const router = express.Router();
router.use(requireAuth);

router.get('/', async (req, res) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 30));
    const [notifications, unreadCount] = await Promise.all([
      Notification.find({ user: req.user._id })
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Notification.countDocuments({ user: req.user._id, readAt: null }),
    ]);
    return res.json({ notifications, unreadCount, page, limit });
  } catch {
    return res.status(500).json({ error: 'Unable to load notifications.' });
  }
});

router.patch('/:notificationId/read', async (req, res) => {
  try {
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.notificationId, user: req.user._id, readAt: null },
      { $set: { readAt: new Date() } },
      { returnDocument: 'after' }
    ).lean();
    if (!notification) return res.status(404).json({ error: 'Notification not found.' });
    return res.json({ notification });
  } catch {
    return res.status(400).json({ error: 'Unable to update notification.' });
  }
});

export default router;
