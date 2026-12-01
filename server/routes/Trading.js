import express from 'express';
import mongoose from 'mongoose';
import { requireAuth } from '../db/middleware/auth.js';
import MarketAsset from '../models/MarketAsset.js';
import Position from '../models/Position.js';
import TradeOrder from '../models/TradeOrder.js';
import {
  copyTraderOrder,
  copyTraderPositionClose,
} from '../controllers/copyTradingControllers.js';
import {
  calculatePositionPnl,
  ensureTradingAccount,
  placeMarketOrder,
} from '../services/TradingService.js';
import { closePositionForUser } from '../services/AdminTradingService.js';
import { createAdminAlert } from '../services/AdminAlertService.js';

const router = express.Router();
router.use(requireAuth);

const errorStatus = (error, fallbackStatus = 500) => {
  if (Number.isInteger(error?.status) && error.status >= 400 && error.status < 600) {
    return error.status;
  }
  if (error?.name === 'ValidationError' || error?.name === 'CastError') return 400;
  return error?.name === 'MongoServerError' ? 500 : fallbackStatus;
};

const respondWithError = (res, error, fallbackStatus = 400) =>
  res.status(errorStatus(error, fallbackStatus)).json({
    error: error?.message || 'Trading request could not be completed.',
  });

router.get('/assets', async (_req, res) => {
  const assets = await MarketAsset.find({ enabled: true })
    .select('symbol name assetClass quoteCurrency price bid ask minQuantity maxQuantity maxLeverage priceUpdatedAt')
    .sort({ symbol: 1 })
    .lean();
  return res.json({ assets });
});

router.get('/account', async (req, res) => {
  const account = await ensureTradingAccount(req.user._id);
  return res.json({ account });
});

router.get('/positions', async (req, res) => {
  const positions = await Position.find({ user: req.user._id, status: 'open' })
    .sort({ openedAt: -1 })
    .lean();
  const symbols = [...new Set(positions.map((position) => position.symbol))];
  const markets = await MarketAsset.find({ symbol: { $in: symbols } })
    .select('symbol price bid ask')
    .lean();
  const marketBySymbol = new Map(markets.map((market) => [market.symbol, market]));
  return res.json({
    positions: positions.map((position) => ({
      ...position,
      unrealizedPnl: calculatePositionPnl(position, marketBySymbol.get(position.symbol)),
    })),
  });
});

router.get('/orders', async (req, res) => {
  const requestedLimit = Number(req.query.limit) || 50;
  const limit = Math.min(Math.max(Math.trunc(requestedLimit), 1), 200);
  const orders = await TradeOrder.find({ user: req.user._id })
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();
  return res.json({ orders });
});

router.get('/analytics', async (req, res) => {
  const now = new Date();
  const startOfDay = new Date(now);
  startOfDay.setUTCHours(0, 0, 0, 0);
  const startOfWeek = new Date(startOfDay);
  const weekDay = (startOfWeek.getUTCDay() + 6) % 7;
  startOfWeek.setUTCDate(startOfWeek.getUTCDate() - weekDay);
  const startOfMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const startOfYear = new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
  const historyStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1));

  const positions = await Position.find({ user: req.user._id, status: 'closed' })
    .select('symbol realizedPnl closeFee closedAt')
    .sort({ closedAt: -1 })
    .limit(500)
    .lean();
  const positionIds = positions.map((position) => position._id);
  const orders = positionIds.length
    ? await TradeOrder.find({ user: req.user._id, position: { $in: positionIds }, status: 'filled' })
        .select('position fee')
        .lean()
    : [];
  const feesByPosition = new Map();
  for (const order of orders) {
    const key = String(order.position);
    feesByPosition.set(key, (feesByPosition.get(key) || 0) + Number(order.fee || 0));
  }
  const closed = positions.map((position) => ({
    ...position,
    netPnl:
      Number(position.realizedPnl || 0) -
      Number(feesByPosition.get(String(position._id)) || 0),
  }));
  const periodStats = (since) => {
    const matching = closed.filter((position) => position.closedAt && position.closedAt >= since);
    return {
      pnl: matching.reduce((sum, position) => sum + position.netPnl, 0),
      trades: matching.length,
      wins: matching.filter((position) => position.netPnl > 0).length,
    };
  };
  const monthlyPnl = new Map();
  for (const position of closed) {
    if (!position.closedAt || position.closedAt < historyStart) continue;
    const key = `${position.closedAt.getUTCFullYear()}-${position.closedAt.getUTCMonth()}`;
    monthlyPnl.set(key, (monthlyPnl.get(key) || 0) + position.netPnl);
  }
  const monthlyHistory = [];
  for (let offset = 11; offset >= 0; offset -= 1) {
    const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1));
    const key = `${month.getUTCFullYear()}-${month.getUTCMonth()}`;
    monthlyHistory.push({
      month: month.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' }),
      pnl: Number(monthlyPnl.get(key) || 0),
    });
  }
  const daily = periodStats(startOfDay);
  const weekly = periodStats(startOfWeek);
  const monthly = periodStats(startOfMonth);
  const yearly = periodStats(startOfYear);
  const closedTradeWins = closed.filter((position) => position.netPnl > 0).length;

  return res.json({
    periods: { daily, weekly, monthly, yearly },
    closedTradeWindow: {
      trades: closed.length,
      wins: closedTradeWins,
      winRate: closed.length ? (closedTradeWins / closed.length) * 100 : null,
    },
    monthlyHistory,
    historyLimit: 500,
    asOf: now,
  });
});

router.post('/orders/market', async (req, res) => {
  try {
    const result = await placeMarketOrder({
      userId: req.user._id,
      symbol: req.body.symbol,
      side: req.body.side,
      quantity: req.body.quantity,
      leverage: req.body.leverage,
      clientOrderId: req.body.clientOrderId,
    });

    let copySummary = { copied: 0, failed: 0 };
    try {
      copySummary = await copyTraderOrder(result.order);
    } catch (error) {
      console.error('Copy order dispatch failed:', error.message);
      copySummary = {
        copied: 0,
        failed: 0,
        error: 'The trade filled, but copy dispatch could not be completed.',
      };
    }

    if (!result.replayed && result.order?.status === 'filled') {
      void createAdminAlert({
        type: 'trade',
        title: 'New trading order',
        message: `A user placed a ${result.order.side} ${result.order.symbol} order.`,
        metadata: {
          orderId: String(result.order._id),
          symbol: result.order.symbol,
          side: result.order.side,
          copiedTrades: copySummary.copied || 0,
          failedCopies: copySummary.failed || 0,
        },
      }).catch((error) => console.error('Unable to create trading alert:', error.message));
      if (copySummary.copied > 0) {
        void createAdminAlert({
          type: 'copy',
          title: 'Copy trades dispatched',
          message: `A trader order was copied to ${copySummary.copied} follower account${copySummary.copied === 1 ? '' : 's'}.`,
          metadata: {
            orderId: String(result.order._id),
            symbol: result.order.symbol,
            side: result.order.side,
            copiedTrades: copySummary.copied,
            failedCopies: copySummary.failed || 0,
          },
        }).catch((error) => console.error('Unable to create copy-trade alert:', error.message));
      }
    }

    return res.status(result.replayed ? 200 : 201).json({
      order: result.order,
      position: result.position,
      account: result.account,
      replayed: result.replayed,
      copySummary,
    });
  } catch (error) {
    return respondWithError(res, error);
  }
});

router.post('/positions/:id/close', async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ error: 'Invalid position ID.' });
  }
  try {
    const result = await closePositionForUser(
      req.params.id,
      req.user._id,
      req.user._id
    );
    let copySummary = { copied: 0, failed: 0 };
    if (!result.alreadyClosed) {
      try {
        copySummary = await copyTraderPositionClose(result.position);
      } catch (error) {
        console.error('Copied position close dispatch failed:', error.message);
        copySummary = {
          copied: 0,
          failed: 0,
          error: 'The position closed, but copied position updates could not be completed.',
        };
      }
    }
    return res.json({ ...result, copySummary });
  } catch (error) {
    return respondWithError(res, error);
  }
});

router.use((error, _req, res, next) => {
  if (res.headersSent) return next(error);
  console.error('Trading request failed:', error.message);
  return respondWithError(res, error, 500);
});

export default router;
