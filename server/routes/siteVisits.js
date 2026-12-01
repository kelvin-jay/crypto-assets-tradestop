import express from 'express';
import { createAdminAlert } from '../services/AdminAlertService.js';

const router = express.Router();
const visitCooldowns = new Map();
const VISIT_COOLDOWN_MS = 15 * 60 * 1000;

const readVisitorKey = (req) => String(req.ip || 'unknown').slice(0, 100);

router.post('/visit', async (req, res) => {
  const visitorKey = readVisitorKey(req);
  const now = Date.now();
  const lastVisitAt = visitCooldowns.get(visitorKey) || 0;
  if (now - lastVisitAt < VISIT_COOLDOWN_MS) {
    return res.status(202).json({ recorded: false });
  }

  const path = String(req.body?.path || '/')
    .split('?')[0]
    .slice(0, 120);
  if (!path.startsWith('/') || path.startsWith('//')) {
    return res.status(400).json({ error: 'A valid page path is required.' });
  }

  visitCooldowns.set(visitorKey, now);
  try {
    await createAdminAlert({
      type: 'visit',
      title: 'New website visit',
      message: `A visitor opened ${path}.`,
      metadata: { path },
    });
    if (visitCooldowns.size > 20000) {
      for (const [key, timestamp] of visitCooldowns) {
        if (now - timestamp > VISIT_COOLDOWN_MS) visitCooldowns.delete(key);
      }
    }
    return res.status(202).json({ recorded: true });
  } catch (error) {
    if (visitCooldowns.get(visitorKey) === now) visitCooldowns.delete(visitorKey);
    console.error('Unable to record website visit alert:', error.message);
    return res.status(500).json({ error: 'Unable to record website visit.' });
  }
});

export default router;
