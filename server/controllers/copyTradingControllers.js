import mongoose from 'mongoose';
import CopyTrading from '../models/CopyTrading.js';
import Position from '../models/Position.js';
import TradeOrder from '../models/TradeOrder.js';
import TraderProfile from '../models/TraderProfile.js';
import TraderReview from '../models/TraderReview.js';
import SimulatedCopyTrade from '../models/SimulatedCopyTrade.js';
import User from '../models/User.js';
import { closePositionForUser } from '../services/AdminTradingService.js';
import {
  getDemoTraderById,
  getDemoTraders,
  isDemoTraderCatalogEnabled,
} from '../services/DemoTraderCatalog.js';
import { placeMarketOrder } from '../services/TradingService.js';
import { createAdminAlert } from '../services/AdminAlertService.js';

const MINIMUM_ALLOCATION = 50;
const MAXIMUM_ALLOCATION = 100000;
const DEMO_ACCOUNT_BALANCE = 10000;

const invalidRequest = (res, message, status = 400) =>
  res.status(status).json({ error: message });

const toPublicTrader = (user, profile, stats = {}, review = {}) => ({
  _id: String(user._id),
  fullName: profile?.displayName || user.name || 'Trader',
  avatarUrl: profile?.avatarUrl || '',
  bio: profile?.bio || '',
  specialties: profile?.specialties || [],
  riskLevel: profile?.riskLevel || 'medium',
  verified: Boolean(profile?.verified && profile?.verifiedBy && profile?.verifiedAt),
  joinedAt: user.createdAt,
  rating: review.average || 0,
  reviewCount: review.count || 0,
  followers: stats.followers || 0,
  totalTrades: stats.totalTrades || 0,
  totalProfit: stats.totalProfit || 0,
  winRate: stats.winRate || 0,
  roi: stats.roi || 0,
  monthlyReturn: stats.monthlyReturn || 0,
});

const getStatsByTrader = async (traderIds) => {
  if (!traderIds.length) return new Map();
  const ids = traderIds.map((id) => new mongoose.Types.ObjectId(String(id)));
  const firstMonth = new Date();
  firstMonth.setDate(1);
  firstMonth.setHours(0, 0, 0, 0);
  firstMonth.setMonth(firstMonth.getMonth() - 5);

  const [positionTotals, monthlyTotals, followerTotals, totalFees, monthlyFees] = await Promise.all([
    Position.aggregate([
      { $match: { user: { $in: ids }, status: 'closed', source: 'manual' } },
      {
        $group: {
          _id: '$user',
          totalTrades: { $sum: 1 },
          totalProfit: { $sum: { $ifNull: ['$realizedPnl', 0] } },
          winningTrades: {
            $sum: { $cond: [{ $gt: [{ $ifNull: ['$realizedPnl', 0] }, 0] }, 1, 0] },
          },
          averageHoldMs: {
            $avg: {
              $cond: [
                { $and: [{ $ne: ['$openedAt', null] }, { $ne: ['$closedAt', null] }] },
                { $subtract: ['$closedAt', '$openedAt'] },
                null,
              ],
            },
          },
        },
      },
    ]),
    Position.aggregate([
      {
        $match: {
          user: { $in: ids },
          status: 'closed',
          source: 'manual',
          closedAt: { $gte: firstMonth },
        },
      },
      {
        $group: {
          _id: {
            user: '$user',
            year: { $year: '$closedAt' },
            month: { $month: '$closedAt' },
          },
          profit: { $sum: { $ifNull: ['$realizedPnl', 0] } },
          trades: { $sum: 1 },
        },
      },
    ]),
    CopyTrading.aggregate([
      { $match: { trader: { $in: ids }, status: 'active' } },
      { $group: { _id: '$trader', followers: { $sum: 1 } } },
    ]),
    TradeOrder.aggregate([
      { $match: { user: { $in: ids }, status: 'filled', source: 'manual' } },
      { $group: { _id: '$user', fees: { $sum: { $ifNull: ['$fee', 0] } } } },
    ]),
    TradeOrder.aggregate([
      {
        $match: {
          user: { $in: ids },
          status: 'filled',
          source: 'manual',
          executedAt: { $gte: firstMonth },
        },
      },
      {
        $group: {
          _id: {
            user: '$user',
            year: { $year: '$executedAt' },
            month: { $month: '$executedAt' },
          },
          fees: { $sum: { $ifNull: ['$fee', 0] } },
          orders: { $sum: 1 },
        },
      },
    ]),
  ]);

  const totalsById = new Map(positionTotals.map((item) => [String(item._id), item]));
  const feesById = new Map(totalFees.map((item) => [String(item._id), Number(item.fees || 0)]));
  const followersById = new Map(
    followerTotals.map((item) => [String(item._id), item.followers])
  );
  const monthlyById = new Map();
  for (const item of monthlyTotals) {
    const key = String(item._id.user);
    if (!monthlyById.has(key)) monthlyById.set(key, new Map());
    monthlyById.get(key).set(`${item._id.year}-${item._id.month}`, {
      profit: item.profit,
      trades: item.trades,
    });
  }
  const monthlyFeesById = new Map();
  for (const item of monthlyFees) {
    const key = String(item._id.user);
    if (!monthlyFeesById.has(key)) monthlyFeesById.set(key, new Map());
    monthlyFeesById.get(key).set(`${item._id.year}-${item._id.month}`, {
      fees: item.fees,
      orders: item.orders,
    });
  }

  const results = new Map();
  for (const id of traderIds) {
    const key = String(id);
    const totals = totalsById.get(key) || {};
    const grossProfit = Number(totals.totalProfit || 0);
    const totalProfit = grossProfit - Number(feesById.get(key) || 0);
    const totalTrades = Number(totals.totalTrades || 0);
    const monthly = monthlyById.get(key) || new Map();
    const monthlyFees = monthlyFeesById.get(key) || new Map();
    const performance = [];
    for (let offset = 5; offset >= 0; offset -= 1) {
      const month = new Date(firstMonth);
      month.setMonth(firstMonth.getMonth() + (5 - offset));
      const monthKey = `${month.getFullYear()}-${month.getMonth() + 1}`;
      const monthTotals = monthly.get(monthKey) || {};
      const monthOrderTotals = monthlyFees.get(monthKey) || {};
      const profit = Number(monthTotals.profit || 0) - Number(monthOrderTotals.fees || 0);
      performance.push({
        month: month.toLocaleString('en-US', { month: 'short' }),
        return: (profit / DEMO_ACCOUNT_BALANCE) * 100,
        trades: Number(monthTotals.trades || 0),
        orders: Number(monthOrderTotals.orders || 0),
      });
    }
    if (!performance.some((month) => month.trades > 0 || month.orders > 0)) {
      performance.length = 0;
    }

    const latestMonth = performance[performance.length - 1];
    results.set(key, {
      followers: Number(followersById.get(key) || 0),
      totalTrades,
      totalProfit,
      winRate: totalTrades ? (Number(totals.winningTrades || 0) / totalTrades) * 100 : 0,
      roi: (totalProfit / DEMO_ACCOUNT_BALANCE) * 100,
      monthlyReturn: latestMonth?.return || 0,
      avgHoldHours: Number(totals.averageHoldMs || 0) / (1000 * 60 * 60),
      performance,
      maxDrawdown: null,
      sharpeRatio: null,
    });
  }
  return results;
};

const getTrustedReviewData = async (traderIds) => {
  const stats = new Map();
  const reviewsByTrader = new Map();
  if (!traderIds.length) return { stats, reviewsByTrader };

  const reviews = await TraderReview.find({ trader: { $in: traderIds } })
    .select('trader reviewer rating comment createdAt')
    .populate('reviewer', 'name')
    .sort({ createdAt: -1 })
    .lean();
  if (!reviews.length) return { stats, reviewsByTrader };

  const pairs = await TradeOrder.aggregate([
    {
      $match: {
        copiedFromTrader: { $in: traderIds },
        source: 'copy',
        status: 'filled',
      },
    },
    {
      $group: {
        _id: { trader: '$copiedFromTrader', reviewer: '$user' },
      },
    },
  ]);
  const copiedPairs = new Set(
    pairs.map((item) => `${String(item._id.trader)}:${String(item._id.reviewer)}`)
  );
  const trustedReviews = reviews.filter((review) =>
    copiedPairs.has(`${String(review.trader)}:${String(review.reviewer?._id || review.reviewer)}`)
  );

  for (const review of trustedReviews) {
    const traderId = String(review.trader);
    const current = stats.get(traderId) || { average: 0, count: 0, total: 0 };
    current.total += Number(review.rating || 0);
    current.count += 1;
    current.average = current.total / current.count;
    stats.set(traderId, current);
    if (!reviewsByTrader.has(traderId)) reviewsByTrader.set(traderId, []);
    reviewsByTrader.get(traderId).push(review);
  }
  for (const value of stats.values()) delete value.total;
  return { stats, reviewsByTrader };
};

export const topTraders = async (req, res) => {
  const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 100);
  const publishedProfiles = await TraderProfile.find({ published: true })
    .select('user')
    .lean();
  const publishedIds = publishedProfiles.map((profile) => profile.user);
  const traders = await User.find({
    role: 'trader',
    status: 'active',
    _id: { $in: publishedIds, $ne: req.user._id },
  })
    .select('name createdAt')
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();

  const ids = traders.map((trader) => trader._id);
  const [profiles, stats, reviewData] = await Promise.all([
    TraderProfile.find({ user: { $in: ids } }).lean(),
    getStatsByTrader(ids),
    getTrustedReviewData(ids),
  ]);
  const profilesById = new Map(profiles.map((profile) => [String(profile.user), profile]));
  const result = traders.map((trader) =>
    toPublicTrader(
      trader,
      profilesById.get(String(trader._id)),
      stats.get(String(trader._id)),
      reviewData.stats.get(String(trader._id))
    )
  );

  const demoTraders = isDemoTraderCatalogEnabled() ? getDemoTraders() : [];
  const demoIds = new Set(demoTraders.map((trader) => String(trader._id)));
  const realTraders = result.filter((trader) => !demoIds.has(String(trader._id)));
  return res.json({ traders: [...demoTraders, ...realTraders].slice(0, limit) });
};

export const traderProfileById = async (req, res) => {
  const { traderId } = req.params;
  const demoTrader = isDemoTraderCatalogEnabled() ? getDemoTraderById(traderId) : null;
  if (demoTrader) {
    return res.json({
      trader: {
        ...demoTrader,
        stats: {
          followers: demoTrader.followers,
          activeFollowers: demoTrader.activeFollowers,
          totalTrades: demoTrader.totalTrades,
          totalProfit: demoTrader.totalProfit,
          winRate: demoTrader.winRate,
          monthlyReturn: demoTrader.monthlyReturn,
          avgHoldHours: demoTrader.avgHoldHours,
          maxDrawdown: demoTrader.maxDrawdown,
          sharpeRatio: demoTrader.sharpeRatio,
          riskLevel: demoTrader.riskLevel,
        },
        reviews: [],
        canReview: false,
      },
    });
  }
  if (!mongoose.Types.ObjectId.isValid(traderId)) {
    return invalidRequest(res, 'Invalid trader ID.');
  }
  const trader = await User.findOne({
    _id: traderId,
    role: 'trader',
    status: 'active',
  })
    .select('name createdAt')
    .lean();
  if (!trader) return invalidRequest(res, 'Trader not found.', 404);
  const publishedProfile = await TraderProfile.findOne({ user: trader._id, published: true })
    .select('_id')
    .lean();
  if (!publishedProfile) return invalidRequest(res, 'Trader profile is not published.', 404);

  const [profile, statsMap, reviewData, copiedOrder] = await Promise.all([
    TraderProfile.findOne({ user: trader._id }).lean(),
    getStatsByTrader([trader._id]),
    getTrustedReviewData([trader._id]),
    TradeOrder.exists({
      user: req.user._id,
      copiedFromTrader: trader._id,
      source: 'copy',
      status: 'filled',
    }),
  ]);
  const stats = statsMap.get(String(trader._id)) || {};
  const review = reviewData.stats.get(String(trader._id)) || {};

  return res.json({
    trader: {
      ...toPublicTrader(trader, profile, stats, review),
      stats: {
        ...stats,
        riskLevel: profile?.riskLevel || 'medium',
        activeFollowers: stats.followers || 0,
      },
      performance: stats.performance || [],
      reviews: (reviewData.reviewsByTrader.get(String(trader._id)) || [])
        .slice(0, 50)
        .map((item) => ({
        id: String(item._id),
        reviewer: item.reviewer?.name || 'Former user',
        role: 'Copy trader',
        rating: item.rating,
        message: item.comment,
        date: item.createdAt,
        })),
      canReview: Boolean(copiedOrder),
    },
  });
};

export const myCopyRelations = async (req, res) => {
  const relations = await CopyTrading.find({ follower: req.user._id })
    .populate('trader', 'name createdAt')
    .sort({ updatedAt: -1 })
    .lean();
  const traders = relations.map((relation) => relation.trader).filter(Boolean);
  const ids = traders.map((trader) => trader._id);
  const [profiles, stats] = await Promise.all([
    TraderProfile.find({ user: { $in: ids } }).lean(),
    getStatsByTrader(ids),
  ]);
  const profilesById = new Map(profiles.map((profile) => [String(profile.user), profile]));
  return res.json({
    connections: relations.map((relation) => {
      const trader = relation.trader;
      if (!trader) return { ...relation, trader: null, traderProfile: null };
      const profile = profilesById.get(String(trader._id));
      const traderStats = stats.get(String(trader._id)) || {};
      return {
        ...relation,
        trader: {
          _id: String(trader._id),
          fullName: profile?.displayName || trader.name || 'Trader',
        },
        traderProfile: {
          monthlyReturn: traderStats.monthlyReturn || 0,
          riskLevel: profile?.riskLevel || 'medium',
          specialties: profile?.specialties || [],
        },
      };
    }),
  });
};

export const followTrader = async (req, res) => {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const traderId = String(body.traderId || '').trim();
  const amountPerTrade = Number(body.amountPerTrade);
  if (!mongoose.Types.ObjectId.isValid(traderId)) {
    return invalidRequest(res, 'A valid trader ID is required.');
  }
  if (isDemoTraderCatalogEnabled() && getDemoTraderById(traderId)) {
    return invalidRequest(res, 'Preview profiles are illustrative and cannot be copied.', 409);
  }
  if (
    !Number.isFinite(amountPerTrade) ||
    amountPerTrade < MINIMUM_ALLOCATION ||
    amountPerTrade > MAXIMUM_ALLOCATION
  ) {
    return invalidRequest(
      res,
      `Amount per trade must be between $${MINIMUM_ALLOCATION} and $${MAXIMUM_ALLOCATION}.`
    );
  }
  if (String(req.user._id) === traderId) {
    return invalidRequest(res, 'You cannot copy your own trading account.');
  }

  const trader = await User.findOne({
    _id: traderId,
    role: 'trader',
    status: 'active',
  }).select('_id');
  if (!trader) return invalidRequest(res, 'Trader is not available for copying.', 404);
  const profile = await TraderProfile.findOne({ user: trader._id, published: true })
    .select('_id')
    .lean();
  if (!profile) return invalidRequest(res, 'Trader is not published for copying.', 404);

  const existing = await CopyTrading.findOne({ follower: req.user._id, trader: trader._id });
  if (existing && ['pending', 'approved', 'active', 'paused'].includes(existing.status)) {
    return invalidRequest(res, 'A copy request or active connection already exists for this trader.', 409);
  }

  const relation = existing || new CopyTrading({
    follower: req.user._id,
    trader: trader._id,
  });
  relation.amountPerTrade = amountPerTrade;
  relation.status = 'pending';
  relation.requestNote = String(body.requestNote || '').trim().slice(0, 1000);
  relation.adminNote = '';
  relation.reviewedBy = null;
  relation.requestedAt = new Date();
  relation.approvedAt = null;
  relation.rejectedAt = null;
  relation.stoppedAt = null;
  relation.lastCopyError = '';
  await relation.save();
  void createAdminAlert({
    type: 'copy',
    title: 'New copy-trading request',
    message: 'A user requested to follow a trader. Review the request in Copy Trading.',
    metadata: {
      requestId: String(relation._id),
      traderId: String(trader._id),
      status: relation.status,
    },
  }).catch((error) => console.error('Unable to create copy request alert:', error.message));
  return res.status(201).json({ connection: relation });
};

export const updateCopyRelation = async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return invalidRequest(res, 'Invalid copy connection ID.');
  }
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const updates = {};
  if (Object.prototype.hasOwnProperty.call(body, 'status')) {
    if (!['active', 'paused', 'stopped'].includes(body.status)) {
      return invalidRequest(res, 'Status must be active, paused, or stopped.');
    }
    updates.status = body.status;
  }
  if (Object.prototype.hasOwnProperty.call(body, 'amountPerTrade')) {
    const amount = Number(body.amountPerTrade);
    if (
      !Number.isFinite(amount) ||
      amount < MINIMUM_ALLOCATION ||
      amount > MAXIMUM_ALLOCATION
    ) {
      return invalidRequest(
        res,
        `Amount per trade must be between $${MINIMUM_ALLOCATION} and $${MAXIMUM_ALLOCATION}.`
      );
    }
    updates.amountPerTrade = amount;
  }
  if (!Object.keys(updates).length) {
    return invalidRequest(res, 'Provide a valid status or amountPerTrade to update.');
  }

  const existingRelation = await CopyTrading.findOne({
    _id: req.params.id,
    follower: req.user._id,
  }).select('status');
  if (!existingRelation) return invalidRequest(res, 'Copy connection not found.', 404);
  if (!['active', 'paused'].includes(existingRelation.status)) {
    return invalidRequest(
      res,
      'Only administrator-approved active or paused connections can be updated.',
      409
    );
  }
  if (Object.prototype.hasOwnProperty.call(updates, 'status')) {
    if (!['active', 'paused'].includes(updates.status)) {
      return invalidRequest(res, 'Users can only pause or resume an active copy connection.', 403);
    }
  }

  const relation = await CopyTrading.findOneAndUpdate(
    { _id: req.params.id, follower: req.user._id },
    { $set: updates },
    { new: true, runValidators: true }
  );
  if (!relation) return invalidRequest(res, 'Copy connection not found.', 404);
  return res.json({ connection: relation });
};

export const mySimulatedTrades = async (req, res) => {
  const query = { follower: req.user._id };
  const status = String(req.query.status || '').trim();
  if (['open', 'completed'].includes(status)) query.status = status;
  const [trades, relationships] = await Promise.all([
    SimulatedCopyTrade.find(query)
      .populate('trader', 'name')
      .populate({
        path: 'relationship',
        populate: { path: 'trader', select: 'name' },
      })
      .sort({ openedAt: -1, createdAt: -1 })
      .lean(),
    CopyTrading.find({ follower: req.user._id })
      .populate('trader', 'name')
      .sort({ updatedAt: -1 })
      .lean(),
  ]);
  const completed = trades.filter((trade) => trade.status === 'completed');
  const wins = completed.filter((trade) => trade.outcome === 'won').length;
  const losses = completed.filter((trade) => trade.outcome === 'lost').length;
  const performance = completed.reduce(
    (sum, trade) => sum + Number(trade.simulatedPnl || 0),
    0
  );
  return res.json({
    trades,
    relationships,
    performance: {
      totalTrades: completed.length,
      wins,
      losses,
      simulatedPnl: performance,
      simulated: true,
    },
  });
};

export const mySimulatedTradeById = async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.tradeId)) {
    return invalidRequest(res, 'Invalid simulated trade ID.');
  }
  const trade = await SimulatedCopyTrade.findOne({
    _id: req.params.tradeId,
    follower: req.user._id,
  })
    .populate('trader', 'name')
    .lean();
  if (!trade) return invalidRequest(res, 'Simulated trade not found.', 404);
  return res.json({ trade });
};

export const submitTraderReview = async (req, res) => {
  const { traderId } = req.params;
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const rating = Number(body.rating);
  const comment = String(body.comment || '').trim();
  if (isDemoTraderCatalogEnabled() && getDemoTraderById(traderId)) {
    return invalidRequest(res, 'Preview profiles do not accept reviews.', 409);
  }
  if (!mongoose.Types.ObjectId.isValid(traderId)) {
    return invalidRequest(res, 'Invalid trader ID.');
  }
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return invalidRequest(res, 'Rating must be a whole number from 1 to 5.');
  }
  if (comment.length < 12 || comment.length > 500) {
    return invalidRequest(res, 'Review must be between 12 and 500 characters.');
  }
  if (String(req.user._id) === traderId) {
    return invalidRequest(res, 'You cannot review your own trading account.');
  }
  const [trader, copiedOrder] = await Promise.all([
    User.findOne({ _id: traderId, role: 'trader', status: 'active' }).select('_id'),
    TradeOrder.exists({
      user: req.user._id,
      copiedFromTrader: traderId,
      source: 'copy',
      status: 'filled',
    }),
  ]);
  if (!trader) return invalidRequest(res, 'Trader not found.', 404);
  if (!copiedOrder) return invalidRequest(res, 'Only users with a copied trade can review this trader.', 403);

  const review = await TraderReview.findOneAndUpdate(
    { trader: trader._id, reviewer: req.user._id },
    { $set: { rating, comment } },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
  );
  return res.json({ review });
};

export const copyTraderOrder = async (sourceOrder) => {
  if (
    !sourceOrder ||
    sourceOrder.source !== 'manual' ||
    sourceOrder.executionKind === 'close' ||
    sourceOrder.status !== 'filled'
  ) {
    return { copied: 0, failed: 0 };
  }

  const relations = await CopyTrading.find({
    trader: sourceOrder.user,
    status: 'active',
  });
  let copied = 0;
  let failed = 0;
  const price = Number(sourceOrder.filledPrice || sourceOrder.requestedPrice);

  for (const relation of relations) {
    try {
      if (!Number.isFinite(price) || price <= 0) {
        throw new Error('Trader order has no valid execution price.');
      }
      const quantity = Number(relation.amountPerTrade) / price;
      await placeMarketOrder({
        userId: relation.follower,
        symbol: sourceOrder.symbol,
        side: sourceOrder.side,
        quantity,
        leverage: sourceOrder.leverage,
        clientOrderId: `COPY-${relation._id}-${sourceOrder._id}`,
        source: 'copy',
        copiedFromTrader: sourceOrder.user,
        copyRelation: relation._id,
      });
      await CopyTrading.updateOne(
        { _id: relation._id },
        {
          $inc: { copiedTrades: 1 },
          $set: { lastCopiedAt: new Date(), lastCopyError: '' },
        }
      );
      copied += 1;
    } catch (error) {
      failed += 1;
      await CopyTrading.updateOne(
        { _id: relation._id },
        {
          $inc: { failedCopies: 1 },
          $set: { lastCopyError: String(error.message || 'Copy order failed.').slice(0, 500) },
        }
      );
    }
  }
  return { copied, failed };
};

export const copyTraderPositionClose = async (sourcePosition) => {
  if (!sourcePosition || sourcePosition.source !== 'manual') {
    return { copied: 0, failed: 0 };
  }
  const relations = await CopyTrading.find({ trader: sourcePosition.user });
  let copied = 0;
  let failed = 0;
  for (const relation of relations) {
    try {
      const position = await Position.findOne({
        user: relation.follower,
        copyRelation: relation._id,
        symbol: sourcePosition.symbol,
        side: sourcePosition.side,
        status: 'open',
      });
      if (!position) continue;
      await closePositionForUser(position._id, relation.follower, sourcePosition.user);
      copied += 1;
    } catch (error) {
      failed += 1;
      await CopyTrading.updateOne(
        { _id: relation._id },
        {
          $inc: { failedCopies: 1 },
          $set: { lastCopyError: String(error.message || 'Copied position close failed.').slice(0, 500) },
        }
      );
    }
  }
  return { copied, failed };
};
