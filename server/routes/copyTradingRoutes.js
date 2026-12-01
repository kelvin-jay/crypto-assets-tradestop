import express from 'express';
import { requireAuth } from '../db/middleware/auth.js';
import {
  followTrader,
  mySimulatedTrades,
  mySimulatedTradeById,
  myCopyRelations,
  submitTraderReview,
  topTraders,
  traderProfileById,
  updateCopyRelation,
} from '../controllers/copyTradingControllers.js';

const router = express.Router();

router.use(requireAuth);
router.get('/top-traders', topTraders);
router.get('/trader/:traderId', traderProfileById);
router.post('/trader/:traderId/reviews', submitTraderReview);
router.get('/my', myCopyRelations);
router.get('/my/trades', mySimulatedTrades);
router.get('/my/trades/:tradeId', mySimulatedTradeById);
router.post('/follow', followTrader);
router.patch('/:id', updateCopyRelation);

router.use((error, _req, res, next) => {
  if (res.headersSent) return next(error);
  console.error('Copy trading request failed:', error.message);
  return res.status(error.status || 500).json({
    error: error.message || 'Copy trading request could not be completed.',
  });
});

export default router;
