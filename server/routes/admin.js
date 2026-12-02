import express from 'express';
import mongoose from 'mongoose';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import multer from 'multer';
import User from '../models/User.js';
import TraderProfile from '../models/TraderProfile.js';
import CopyTrading from '../models/CopyTrading.js';
import SimulatedCopyTrade from '../models/SimulatedCopyTrade.js';
import TradingAccount from '../models/TradingAccount.js';
import MarketAsset from '../models/MarketAsset.js';
import TradeOrder from '../models/TradeOrder.js';
import Position from '../models/Position.js';
import TradeExecution from '../models/TradeExecution.js';
import KYCSubmission from '../models/KYCSubmission.js';
import UpgradePaymentRequest from '../models/UpgradePaymentRequest.js';
import AdminAuditLog from '../models/AdminAuditLog.js';
import AdminAlert from '../models/AdminAlert.js';
import AdminPushSubscription from '../models/AdminPushSubscription.js';
import Deposit from '../models/Deposit.js';
import FundsAccount from '../models/FundsAccount.js';
import Notification from '../models/Notification.js';
import TransactionLedger from '../models/TransactionLedger.js';
import Withdrawal from '../models/Withdrawal.js';
import WithdrawalAuthorization from '../models/WithdrawalAuthorization.js';
import SupportConversation from '../models/SupportConversation.js';
import Announcement from '../models/Announcement.js';
import SystemSetting from '../models/SystemSetting.js';
import KVNode from '../models/KVNode.js';
import { getTradingSettings } from '../services/TradingSettingsService.js';
import { requireAdmin, requireAuth } from '../db/middleware/auth.js';
import { writeAdminAuditLog } from '../services/AdminAuditService.js';
import { isAdminPushConfigured, isAllowedAdminPushEndpoint } from '../services/AdminAlertService.js';
import { closePositionAsAdmin } from '../services/AdminTradingService.js';
import { copyTraderPositionClose } from '../controllers/copyTradingControllers.js';
import {
  approveDeposit,
  removeWithdrawalAuthorization,
  requireWithdrawalAuthorization,
  updateWithdrawalStatus,
} from '../services/FundsService.js';
import { calculatePositionPnl } from '../services/TradingService.js';
import { defaultTradingSettings } from '../services/TradingSettingsService.js';
import { networksByCurrency } from '../services/UpgradePaymentConfig.js';

const router = express.Router();
const validStatuses = new Set(['active', 'suspended', 'locked']);
const validRoles = new Set(['user', 'support', 'trader', 'admin']);
const validAdminMetricKey = /^(profit|bonus|totalDeposit|totalWithdrawal)[A-Z0-9]{2,12}$/;
const parseNonNegativeAmount = (value) => {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  if (typeof value === 'string' && !value.trim()) return 0;
  const amount = Number(value);
  return Number.isFinite(amount) && amount >= 0 ? amount : null;
};

const supportUploadsRoot = path.resolve(process.cwd(), 'uploads');
fs.mkdirSync(supportUploadsRoot, { recursive: true });
const supportUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, supportUploadsRoot),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase().slice(0, 10);
      cb(null, `support-${crypto.randomUUID()}${ext}`);
    },
  }),
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = new Set([
      'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif',
      'application/pdf', 'text/plain',
    ]);
    if (!allowed.has(file.mimetype)) return cb(new Error('Only images, PDF files, and text files are allowed.'));
    cb(null, true);
  },
});

const handleSupportUpload = (req, res, next) => {
  supportUpload.single('attachment')(req, res, (error) => {
    if (!error) return next();
    const tooLarge = error.code === 'LIMIT_FILE_SIZE';
    return res.status(tooLarge ? 413 : 400).json({
      error: tooLarge ? 'Attachments must be 8 MB or smaller.' : (error.message || 'Unable to upload attachment.'),
    });
  });
};

const sendSupportAttachment = (res, absolutePath, attachment) => {
  const originalName = String(attachment.originalName || attachment.filename || 'support-attachment');
  const safeName = originalName.replace(/[\r\n\"\\]/g, '_').replace(/[^\x20-\x7E]/g, '_');
  const encodedName = encodeURIComponent(originalName).replace(/[!'()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
  res.setHeader('Content-Type', attachment.mimetype || 'application/octet-stream');
  res.setHeader('Content-Disposition', `inline; filename=\"${safeName}\"; filename*=UTF-8''${encodedName}`);
  return res.sendFile(absolutePath);
};

const supportAttachment = (file) => file ? ({
  filename: file.filename,
  originalName: file.originalname,
  mimetype: file.mimetype,
  size: file.size,
  storagePath: file.path,
}) : undefined;

const buildSevenDaySeries = (rows, valueKey) => {
  const values = new Map(rows.map((row) => [row._id, row[valueKey]]));
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  return Array.from({ length: 7 }, (_, index) => {
    const day = new Date(today);
    day.setUTCDate(today.getUTCDate() - (6 - index));
    const key = day.toISOString().slice(0, 10);
    return { date: key, value: values.get(key) || 0 };
  });
};

router.use(requireAuth, requireAdmin);

router.get('/alerts/push-config', (_req, res) => {
  return res.json({
    configured: isAdminPushConfigured(),
    publicKey: process.env.VAPID_PUBLIC_KEY || '',
  });
});

router.get('/alerts', async (req, res) => {
  try {
    const afterId = String(req.query.afterId || '');
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 30));
    const query = {};
    if (afterId) {
      if (!mongoose.Types.ObjectId.isValid(afterId)) {
        return res.status(400).json({ error: 'Invalid alert cursor.' });
      }
      query._id = { $gt: new mongoose.Types.ObjectId(afterId) };
    }
    const [alerts, unreadCount] = await Promise.all([
      AdminAlert.find(query).sort({ _id: afterId ? 1 : -1 }).limit(limit).lean(),
      AdminAlert.countDocuments({ readBy: { $ne: req.user._id } }),
    ]);
    return res.json({
      alerts: alerts.map((alert) => ({
        _id: alert._id,
        type: alert.type,
        title: alert.title,
        message: alert.message,
        metadata: alert.metadata,
        createdAt: alert.createdAt,
        read: (alert.readBy || []).some((id) => String(id) === String(req.user._id)),
      })),
      unreadCount,
    });
  } catch (error) {
    console.error('Unable to load admin alerts:', error.message);
    return res.status(500).json({ error: 'Unable to load admin alerts.' });
  }
});

router.patch('/alerts/read', async (req, res) => {
  try {
    const ids = Array.isArray(req.body?.alertIds)
      ? req.body.alertIds.filter((id) => mongoose.Types.ObjectId.isValid(id))
      : [];
    if (!ids.length) return res.status(400).json({ error: 'Provide one or more valid alert IDs.' });
    await AdminAlert.updateMany(
      { _id: { $in: ids } },
      { $addToSet: { readBy: req.user._id } }
    );
    return res.json({ updated: ids.length });
  } catch (error) {
    console.error('Unable to update admin alert status:', error.message);
    return res.status(500).json({ error: 'Unable to update alert status.' });
  }
});

router.post('/alerts/push-subscriptions', async (req, res) => {
  try {
    const subscription = req.body?.subscription;
    const endpoint = String(subscription?.endpoint || '').trim();
    const p256dh = String(subscription?.keys?.p256dh || '').trim();
    const auth = String(subscription?.keys?.auth || '').trim();
    if (!isAllowedAdminPushEndpoint(endpoint) || !p256dh || !auth || p256dh.length > 512 || auth.length > 256) {
      return res.status(400).json({ error: 'A valid browser push subscription is required.' });
    }
    await AdminPushSubscription.findOneAndUpdate(
      { endpoint },
      {
        $set: {
          admin: req.user._id,
          endpoint,
          keys: { p256dh, auth },
          expirationTime: Number.isFinite(Number(subscription.expirationTime))
            ? Number(subscription.expirationTime)
            : null,
          userAgent: String(req.headers['user-agent'] || '').slice(0, 500),
        },
      },
      { upsert: true, new: true, runValidators: true }
    );
    return res.status(201).json({ subscribed: true });
  } catch (error) {
    console.error('Unable to register admin push subscription:', error.message);
    return res.status(500).json({ error: 'Unable to enable push notifications.' });
  }
});

router.delete('/alerts/push-subscriptions', async (req, res) => {
  try {
    const endpoint = String(req.body?.endpoint || '').trim();
    if (!endpoint) return res.status(400).json({ error: 'Subscription endpoint is required.' });
    await AdminPushSubscription.deleteOne({ admin: req.user._id, endpoint });
    return res.json({ unsubscribed: true });
  } catch (error) {
    console.error('Unable to remove admin push subscription:', error.message);
    return res.status(500).json({ error: 'Unable to disable push notifications.' });
  }
});

router.get('/overview', async (_req, res) => {
  try {
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const chartStart = new Date();
    chartStart.setUTCHours(0, 0, 0, 0);
    chartStart.setUTCDate(chartStart.getUTCDate() - 6);
    const [
      totalUsers,
      verifiedUsers,
      activeUsers,
      suspendedUsers,
      lockedUsers,
      newUsers,
      pendingKyc,
      activeTradingAccounts,
      suspendedTradingAccounts,
      activeMarkets,
      disabledMarkets,
      openPositionsCount,
      openPositionRecords,
      pendingOrders,
      volumeResult,
      recentOrders,
      recentPositions,
      depositGroups,
      withdrawalGroups,
      recentDeposits,
      recentWithdrawals,
      recentAdminActions,
      settings,
      userGrowthRows,
      tradeVolumeRows,
      dailyDepositRows,
      dailyWithdrawalRows,
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ emailVerified: true }),
      User.countDocuments({ $or: [{ status: 'active' }, { status: { $exists: false } }] }),
      User.countDocuments({ status: 'suspended' }),
      User.countDocuments({ status: 'locked' }),
      User.countDocuments({ createdAt: { $gte: since } }),
      KYCSubmission.countDocuments({ kycStatus: 'pending' }),
      TradingAccount.countDocuments({ status: 'active' }),
      TradingAccount.countDocuments({ status: 'suspended' }),
      MarketAsset.countDocuments({ enabled: true }),
      MarketAsset.countDocuments({ enabled: false }),
      Position.countDocuments({ status: 'open' }),
      Position.find({ status: 'open' })
        .select('symbol side quantity averageEntryPrice user createdAt')
        .populate('user', 'name email')
        .sort({ createdAt: -1 })
        .limit(1000)
        .lean(),
      TradeOrder.countDocuments({ status: 'pending' }),
      TradeExecution.aggregate([{ $group: { _id: null, total: { $sum: '$notional' } } }]),
      TradeOrder.find({}).sort({ createdAt: -1 }).limit(8).populate('user', 'name email').lean(),
      Position.find({}).sort({ createdAt: -1 }).limit(8).populate('user', 'name email').lean(),
      Deposit.aggregate([
        { $group: { _id: '$status', count: { $sum: 1 }, amount: { $sum: '$amount' } } },
      ]),
      Withdrawal.aggregate([
        { $group: { _id: '$status', count: { $sum: 1 }, amount: { $sum: '$amount' } } },
      ]),
      Deposit.find({}).sort({ createdAt: -1 }).limit(5).populate('user', 'name email').lean(),
      Withdrawal.find({})
        .sort({ createdAt: -1 })
        .limit(5)
        .populate('user', 'name email')
        .select('-destination')
        .lean(),
      AdminAuditLog.find({})
        .populate('actor', 'name email')
        .sort({ createdAt: -1 })
        .limit(8)
        .lean(),
      getTradingSettings(),
      User.aggregate([
        { $match: { createdAt: { $gte: chartStart } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            count: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      TradeExecution.aggregate([
        { $match: { executedAt: { $gte: chartStart } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$executedAt' } },
            volume: { $sum: '$notional' },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Deposit.aggregate([
        { $match: { status: 'approved', createdAt: { $gte: chartStart } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            amount: { $sum: '$amount' },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Withdrawal.aggregate([
        { $match: { status: 'approved', createdAt: { $gte: chartStart } } },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            amount: { $sum: '$amount' },
          },
        },
        { $sort: { _id: 1 } },
      ]),
    ]);

    const markets = await MarketAsset.find({
      symbol: { $in: [...new Set(openPositionRecords.map((position) => position.symbol))] },
    }).lean();
    const marketBySymbol = new Map(markets.map((market) => [market.symbol, market]));
    const pnlValues = openPositionRecords.map((position) => {
      const market = marketBySymbol.get(position.symbol);
      if (!market) return 0;
      const price = position.side === 'long' ? market.bid : market.ask;
      return (
        (position.side === 'long'
          ? price - position.averageEntryPrice
          : position.averageEntryPrice - price) * position.quantity
      );
    });
    const totalsByStatus = (groups) =>
      Object.fromEntries(
        groups.map((group) => [group._id, { count: group.count, amount: group.amount }])
      );
    const deposits = totalsByStatus(depositGroups);
    const withdrawals = totalsByStatus(withdrawalGroups);
    const recentTransactions = [
      ...recentDeposits.map((record) => ({
        id: String(record._id),
        kind: 'deposit',
        amount: record.amount,
        currency: record.currency,
        status: record.status,
        createdAt: record.createdAt,
        user: record.user,
      })),
      ...recentWithdrawals.map((record) => ({
        id: String(record._id),
        kind: 'withdrawal',
        amount: record.amount,
        currency: record.currency,
        status: record.status,
        createdAt: record.createdAt,
        user: record.user,
      })),
    ]
      .sort((left, right) => new Date(right.createdAt) - new Date(left.createdAt))
      .slice(0, 8);

    return res.json({
      metrics: {
        totalUsers,
        verifiedUsers,
        activeUsers,
        suspendedUsers,
        lockedUsers,
        newUsersLast30Days: newUsers,
        pendingKyc,
        activeTradingAccounts,
        suspendedTradingAccounts,
        activeMarkets,
        disabledMarkets,
        openPositions: openPositionsCount,
        pendingOrders,
        demoTradingVolume: volumeResult[0]?.total || 0,
        activeTradersLast30Days: await TradeOrder.distinct('user', {
          createdAt: { $gte: since },
        }).then((users) => users.length),
        winningOpenPositions: pnlValues.filter((pnl) => pnl > 0).length,
        losingOpenPositions: pnlValues.filter((pnl) => pnl < 0).length,
        totalUnrealizedPnl: pnlValues.reduce((sum, pnl) => sum + pnl, 0),
        totalDeposits: deposits.approved?.amount || 0,
        pendingDeposits: deposits.pending?.count || 0,
        approvedDeposits: deposits.approved?.count || 0,
        totalWithdrawals: withdrawals.approved?.amount || 0,
        pendingWithdrawals: withdrawals.pending?.count || 0,
        approvedWithdrawals: withdrawals.approved?.count || 0,
        declinedWithdrawals: withdrawals.declined?.count || 0,
        tradingEnabled: Boolean(settings.tradingEnabled),
        maintenanceMode: Boolean(settings.maintenanceMode),
      },
      recentOrders,
      recentPositions,
      recentTransactions,
      recentAdminActions,
      charts: {
        userGrowth: buildSevenDaySeries(userGrowthRows, 'count'),
        demoTradingVolume: buildSevenDaySeries(tradeVolumeRows, 'volume'),
        deposits: buildSevenDaySeries(dailyDepositRows, 'amount'),
        withdrawals: buildSevenDaySeries(dailyWithdrawalRows, 'amount'),
      },
      tradingMode: 'demo',
    });
  } catch {
    return res.status(500).json({ error: 'Unable to load admin overview.' });
  }
});

router.get('/users', async (req, res) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 25));
    const search = String(req.query.search || '').trim();
    const status = String(req.query.status || '').trim();
    const sortFields = new Set(['createdAt', 'name', 'email', 'status']);
    const sortBy = sortFields.has(req.query.sortBy) ? req.query.sortBy : 'createdAt';
    const sortDirection = req.query.sortDirection === 'asc' ? 1 : -1;
    const query = {};

    if (validStatuses.has(status)) query.status = status;
    if (search) {
      const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      query.$or = [
        { name: { $regex: escapedSearch, $options: 'i' } },
        { email: { $regex: escapedSearch, $options: 'i' } },
        { _id: /^[a-f\d]{24}$/i.test(search) ? search : null },
      ].filter((condition) => condition._id !== null || !('_id' in condition));
    }

    const [total, records] = await Promise.all([
      User.countDocuments(query),
      User.find(query)
        .select(
          'name email phone role status tradingDisabled withdrawalsDisabled emailVerified createdAt lastLoginAt'
        )
        .sort({ [sortBy]: sortDirection, _id: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
    ]);
    const accountIds = records.map((user) => user._id);
    const accounts = await TradingAccount.find({ user: { $in: accountIds } })
      .select('user accountType currency balance reservedMargin realizedPnl status')
      .lean();
    const accountByUser = new Map(accounts.map((account) => [String(account.user), account]));

    return res.json({
      users: records.map((user) => ({
        ...user,
        uid: String(user._id),
        status: user.status || 'active',
        account: accountByUser.get(String(user._id)) || null,
      })),
      page,
      limit,
      total,
      pages: Math.ceil(total / limit),
    });
  } catch {
    return res.status(500).json({ error: 'Unable to load users.' });
  }
});

router.get('/users/:userId', async (req, res) => {
  try {
    const user = await User.findById(req.params.userId)
      .select(
        'name email phone country role status tradingDisabled withdrawalsDisabled emailVerified createdAt lastLoginAt adminMetrics'
      )
      .lean();
    if (!user) return res.status(404).json({ error: 'User not found.' });

    const [
      account,
      funds,
      positions,
      orders,
      kyc,
      traderProfile,
      depositsByCurrency,
      withdrawalsByCurrency,
      closedPositionSummary,
      openPositions,
    ] = await Promise.all([
      TradingAccount.findOne({ user: user._id }).lean(),
      FundsAccount.find({ user: user._id }).sort({ currency: 1 }).lean(),
      Position.find({ user: user._id }).sort({ createdAt: -1 }).limit(10).lean(),
      TradeOrder.find({ user: user._id }).sort({ createdAt: -1 }).limit(10).lean(),
      KYCSubmission.findOne({ email: user.email }).select('-ssn').lean(),
      TraderProfile.findOne({ user: user._id }).lean(),
      Deposit.aggregate([
        { $match: { user: user._id, status: 'approved' } },
        { $group: { _id: '$currency', total: { $sum: '$amount' }, count: { $sum: 1 } } },
      ]),
      Withdrawal.aggregate([
        { $match: { user: user._id, status: 'approved' } },
        { $group: { _id: '$currency', total: { $sum: '$amount' }, count: { $sum: 1 } } },
      ]),
      Position.aggregate([
        { $match: { user: user._id, status: 'closed' } },
        {
          $addFields: {
            netPnl: {
              $subtract: [
                { $ifNull: ['$realizedPnl', 0] },
                { $ifNull: ['$closeFee', 0] },
              ],
            },
          },
        },
        {
          $group: {
            _id: null,
            realizedPnl: { $sum: '$netPnl' },
            closedPositions: { $sum: 1 },
            winningClosedPositions: {
              $sum: { $cond: [{ $gt: ['$netPnl', 0] }, 1, 0] },
            },
            losingClosedPositions: {
              $sum: { $cond: [{ $lt: ['$netPnl', 0] }, 1, 0] },
            },
          },
        },
      ]),
      Position.find({ user: user._id, status: 'open' })
        .select('symbol side averageEntryPrice quantity status')
        .lean(),
    ]);
    const openMarkets = await MarketAsset.find({
      symbol: { $in: [...new Set(openPositions.map((position) => position.symbol))] },
    })
      .select('symbol price')
      .lean();
    const marketBySymbol = new Map(openMarkets.map((market) => [market.symbol, market]));
    const closedSummary = closedPositionSummary[0] || {};
    let unpricedOpenPositions = 0;
    const unrealizedPnl = openPositions.reduce((sum, position) => {
      const market = marketBySymbol.get(position.symbol);
      if (!market || !Number.isFinite(Number(market.price)) || Number(market.price) <= 0) {
        unpricedOpenPositions += 1;
        return sum;
      }
      return sum + calculatePositionPnl(position, market);
    }, 0);
    const realizedPnl = Number(closedSummary.realizedPnl || 0);
    const toCurrencySummary = (rows) =>
      Object.fromEntries(
        rows.map((row) => [
          row._id,
          { total: Number(row.total || 0), count: Number(row.count || 0) },
        ])
      );

    return res.json({
      user: { ...user, uid: String(user._id), status: user.status || 'active' },
      account,
      funds,
      fundsAccounts: funds,
      financialSummary: {
        deposits: toCurrencySummary(depositsByCurrency),
        withdrawals: toCurrencySummary(withdrawalsByCurrency),
        realizedPnl,
        unrealizedPnl,
        netPnl: realizedPnl + unrealizedPnl,
        winningClosedPositions: Number(closedSummary.winningClosedPositions || 0),
        losingClosedPositions: Number(closedSummary.losingClosedPositions || 0),
        closedPositions: Number(closedSummary.closedPositions || 0),
        openPositions: openPositions.length,
        unpricedOpenPositions,
        tradingCurrency: account?.currency || 'USD',
        asOf: new Date(),
      },
      positions,
      orders,
      traderProfile,
      kyc: kyc
        ? {
            status: kyc.kycStatus,
            submittedAt: kyc.date,
            documentFiles: [kyc.driversLicenseFile, kyc.sscFile].filter(Boolean),
          }
        : null,
    });
  } catch {
    return res.status(400).json({ error: 'Unable to load user details.' });
  }
});

router.get('/users/:userId/transactions', async (req, res) => {
  try {
    const user = await User.findById(req.params.userId).select('_id').lean();
    if (!user) return res.status(404).json({ error: 'User not found.' });

    const transactions = await TransactionLedger.find({ user: user._id })
      .sort({ createdAt: -1 })
      .limit(20)
      .lean();
    return res.json({ transactions });
  } catch {
    return res.status(400).json({ error: 'Unable to load user transactions.' });
  }
});

router.get('/users/:userId/note', async (req, res) => {
  try {
    const user = await User.findById(req.params.userId).select('adminNote').lean();
    if (!user) return res.status(404).json({ error: 'User not found.' });
    return res.json({ note: user.adminNote || '' });
  } catch {
    return res.status(400).json({ error: 'Unable to load user note.' });
  }
});

router.patch('/users/:userId/note', async (req, res) => {
  try {
    if (typeof req.body?.note !== 'string' || req.body.note.length > 5000) {
      return res.status(400).json({ error: 'Note must be a string of 5,000 characters or fewer.' });
    }

    const user = await User.findById(req.params.userId);
    if (!user) return res.status(404).json({ error: 'User not found.' });
    const previousNote = user.adminNote || '';
    user.adminNote = req.body.note;
    await user.save();
    await writeAdminAuditLog(req, {
      action: 'user.note.updated',
      resourceType: 'user',
      resourceId: user._id,
      previousState: { adminNote: previousNote },
      newState: { adminNote: user.adminNote },
    });
    return res.json({ note: user.adminNote });
  } catch {
    return res.status(400).json({ error: 'Unable to save user note.' });
  }
});

router.get('/users/:userId/balances', async (req, res) => {
  try {
    const user = await User.findById(req.params.userId).select('adminMetrics').lean();
    if (!user) return res.status(404).json({ error: 'User not found.' });

    const [accounts, legacyBalancesRecord] = await Promise.all([
      FundsAccount.find({ user: user._id }).select('currency availableBalance').lean(),
      KVNode.findOne({ path: `users/${user._id}/balances` }).select('value').lean(),
    ]);
    const legacyBalances =
      legacyBalancesRecord?.value &&
      typeof legacyBalancesRecord.value === 'object' &&
      !Array.isArray(legacyBalancesRecord.value)
        ? Object.fromEntries(
            Object.entries(legacyBalancesRecord.value).filter(([currency]) =>
              /^[A-Z0-9]{2,12}$/.test(currency)
            )
          )
        : {};
    const balances = Object.fromEntries(
      accounts.map((account) => [account.currency, Number(account.availableBalance || 0)])
    );
    return res.json({
      balances: { ...legacyBalances, ...balances },
      metrics: user.adminMetrics || {},
    });
  } catch {
    return res.status(400).json({ error: 'Unable to load user balances.' });
  }
});

router.patch('/users/:userId/balances', async (req, res) => {
  try {
    const body = req.body || {};
    const rawBalances = body.balances;
    const rawMetrics = body.metrics;
    const hasBalances = rawBalances && typeof rawBalances === 'object' && !Array.isArray(rawBalances);
    const hasMetrics = rawMetrics && typeof rawMetrics === 'object' && !Array.isArray(rawMetrics);
    if ((!hasBalances && !hasMetrics) || (hasBalances && Object.keys(rawBalances).length > 50)) {
      return res.status(400).json({ error: 'Provide valid balance and/or metric values.' });
    }

    const balanceUpdates = {};
    if (hasBalances) {
      for (const [rawCurrency, rawAmount] of Object.entries(rawBalances)) {
        const currency = rawCurrency.trim().toUpperCase();
        const amount = parseNonNegativeAmount(rawAmount);
        if (!/^[A-Z0-9]{2,12}$/.test(currency) || amount === null) {
          return res.status(400).json({ error: `Invalid balance value for ${rawCurrency}.` });
        }
        balanceUpdates[currency] = amount;
      }
    }

    const metricUpdates = {};
    if (hasMetrics) {
      for (const [key, rawAmount] of Object.entries(rawMetrics)) {
        const amount = parseNonNegativeAmount(rawAmount);
        if (!validAdminMetricKey.test(key) || amount === null) {
          return res.status(400).json({ error: `Invalid account metric value for ${key}.` });
        }
        metricUpdates[key] = amount;
      }
    }
    if (!Object.keys(balanceUpdates).length && !Object.keys(metricUpdates).length) {
      return res.status(400).json({ error: 'No balance or metric values were provided.' });
    }

    const user = await User.findById(req.params.userId);
    if (!user) return res.status(404).json({ error: 'User not found.' });

    const accounts = await FundsAccount.find({
      user: user._id,
      currency: { $in: Object.keys(balanceUpdates) },
    });
    const accountByCurrency = new Map(accounts.map((account) => [account.currency, account]));
    const previousBalances = {};
    for (const [currency, amount] of Object.entries(balanceUpdates)) {
      const account = accountByCurrency.get(currency);
      if (account?.status === 'suspended') {
        return res.status(409).json({ error: `${currency} funds account is suspended.` });
      }
      const previousBalance = Number(account?.availableBalance || 0);
      if (amount < Number(account?.reservedBalance || 0)) {
        return res.status(409).json({ error: `${currency} balance cannot be below its reserved amount.` });
      }
      previousBalances[currency] = previousBalance;
    }

    const nextBalances = {};
    for (const [currency, amount] of Object.entries(balanceUpdates)) {
      let account = accountByCurrency.get(currency);
      if (!account) {
        account = await FundsAccount.create({ user: user._id, currency, availableBalance: 0 });
      }
      const previousBalance = Number(account.availableBalance || 0);
      if (previousBalance !== amount) {
        account.availableBalance = amount;
        await account.save();
        await TransactionLedger.create({
          user: user._id,
          fundsAccount: account._id,
          balanceType: 'available',
          type: 'admin_adjustment',
          amount: amount - previousBalance,
          currency,
          previousBalance,
          resultingBalance: amount,
          referenceType: 'admin_user_balance',
          referenceId: String(account._id),
          idempotencyKey: `admin-user-balance:${account._id}:${Date.now()}:${crypto.randomUUID()}`,
          description: `Administrator set ${currency} funds balance.`,
          performedBy: req.user._id,
        });
      }
      nextBalances[currency] = amount;
    }

    const previousMetrics = {};
    if (Object.keys(metricUpdates).length) {
      const currentMetrics = user.adminMetrics || {};
      for (const key of Object.keys(metricUpdates)) {
        previousMetrics[key] = currentMetrics[key] ?? null;
      }
      user.adminMetrics = { ...currentMetrics, ...metricUpdates };
      user.markModified('adminMetrics');
      await user.save();
    }

    await writeAdminAuditLog(req, {
      action: 'user.balances.updated',
      resourceType: 'user',
      resourceId: user._id,
      previousState: { balances: previousBalances, metrics: previousMetrics },
      newState: { balances: nextBalances, metrics: metricUpdates },
    });

    const allAccounts = await FundsAccount.find({ user: user._id })
      .select('currency availableBalance')
      .lean();
    const balances = Object.fromEntries(
      allAccounts.map((account) => [account.currency, Number(account.availableBalance || 0)])
    );
    return res.json({ balances, metrics: user.adminMetrics || {} });
  } catch (error) {
    return res.status(400).json({ error: error.message || 'Unable to update user balances.' });
  }
});

router.patch('/users/:userId/profile', async (req, res) => {
  try {
    const allowedFields = ['name', 'phone'];
    const updates = Object.fromEntries(
      allowedFields
        .filter((field) => Object.hasOwn(req.body || {}, field))
        .map((field) => [field, String(req.body[field] || '').trim()])
    );
    if (!Object.keys(updates).length) {
      return res.status(400).json({ error: 'Provide a name or phone number to update.' });
    }

    const user = await User.findById(req.params.userId);
    if (!user) return res.status(404).json({ error: 'User not found.' });
    const previousState = Object.fromEntries(
      Object.keys(updates).map((field) => [field, user[field]])
    );
    Object.assign(user, updates);
    await user.save();
    await writeAdminAuditLog(req, {
      action: 'user.profile.updated',
      resourceType: 'user',
      resourceId: user._id,
      previousState,
      newState: updates,
    });
    return res.json({ user: { uid: String(user._id), name: user.name, phone: user.phone } });
  } catch {
    return res.status(400).json({ error: 'Unable to update user profile.' });
  }
});

router.patch('/users/:userId/trader-profile', async (req, res) => {
  try {
    const {
      displayName,
      bio,
      avatarUrl,
      specialties,
      riskLevel,
      verified,
      published,
    } = req.body || {};
    if (
      typeof displayName !== 'string' ||
      typeof bio !== 'string' ||
      typeof avatarUrl !== 'string' ||
      !Array.isArray(specialties) ||
      specialties.length > 10 ||
      !['low', 'medium', 'high'].includes(riskLevel) ||
      typeof verified !== 'boolean' ||
      (published !== undefined && typeof published !== 'boolean')
    ) {
      return res.status(400).json({ error: 'Provide valid trader profile details.' });
    }

    const cleanDisplayName = displayName.trim();
    const cleanBio = bio.trim();
    const cleanAvatarUrl = avatarUrl.trim();
    const cleanSpecialties = specialties
      .filter((item) => typeof item === 'string')
      .map((item) => item.trim())
      .filter(Boolean);
    if (cleanDisplayName.length > 80 || cleanBio.length > 1000 || cleanAvatarUrl.length > 500) {
      return res.status(400).json({ error: 'Trader profile fields exceed their allowed length.' });
    }
    if (cleanAvatarUrl && !/^https:\/\//i.test(cleanAvatarUrl)) {
      return res.status(400).json({ error: 'Trader image URL must use HTTPS.' });
    }
    if (cleanSpecialties.length !== specialties.length || cleanSpecialties.some((item) => item.length > 50)) {
      return res.status(400).json({ error: 'Each specialty must be a non-empty label of 50 characters or fewer.' });
    }

    const user = await User.findById(req.params.userId).select('role');
    if (!user) return res.status(404).json({ error: 'User not found.' });
    if (user.role !== 'trader') {
      return res.status(409).json({ error: 'Assign the Trader role before configuring a public trader profile.' });
    }

    let profile = await TraderProfile.findOne({ user: user._id });
    const previousState = profile
      ? {
          displayName: profile.displayName,
          bio: profile.bio,
          avatarUrl: profile.avatarUrl,
          specialties: profile.specialties,
          riskLevel: profile.riskLevel,
          verified: profile.verified,
          verifiedBy: profile.verifiedBy,
          verifiedAt: profile.verifiedAt,
          published: profile.published,
          published: profile.published,
        }
      : null;
    if (!profile) profile = new TraderProfile({ user: user._id });
    const verification = verified
      ? {
          verifiedBy: profile.verifiedBy || req.user._id,
          verifiedAt: profile.verifiedAt || new Date(),
        }
      : { verifiedBy: null, verifiedAt: null };
    Object.assign(profile, {
      displayName: cleanDisplayName,
      bio: cleanBio,
      avatarUrl: cleanAvatarUrl,
      specialties: cleanSpecialties,
      riskLevel,
      verified,
      published: published !== false,
      ...verification,
    });
    await profile.save();
    await writeAdminAuditLog(req, {
      action: 'trader.profile.updated',
      resourceType: 'trader_profile',
      resourceId: profile._id,
      previousState,
      newState: {
        displayName: profile.displayName,
        bio: profile.bio,
        avatarUrl: profile.avatarUrl,
        specialties: profile.specialties,
        riskLevel: profile.riskLevel,
        verified: profile.verified,
        verifiedBy: profile.verifiedBy,
        verifiedAt: profile.verifiedAt,
      },
    });
    return res.json({ traderProfile: profile });
  } catch {
    return res.status(400).json({ error: 'Unable to save trader profile.' });
  }
});

router.patch('/users/:userId/control', async (req, res) => {
  try {
    const body = req.body || {};
    const updates = {};
    if (Object.hasOwn(body, 'status')) {
      if (!validStatuses.has(body.status)) {
        return res.status(400).json({ error: 'Status must be active, suspended, or locked.' });
      }
      updates.status = body.status;
    }
    if (Object.hasOwn(body, 'role')) {
      if (!validRoles.has(body.role)) return res.status(400).json({ error: 'Invalid user role.' });
      updates.role = body.role;
    }
    for (const field of ['tradingDisabled', 'withdrawalsDisabled']) {
      if (Object.hasOwn(body, field)) {
        if (typeof body[field] !== 'boolean') {
          return res.status(400).json({ error: `${field} must be a boolean.` });
        }
        updates[field] = body[field];
      }
    }
    if (!Object.keys(updates).length) {
      return res.status(400).json({ error: 'No supported account controls were provided.' });
    }

    const user = await User.findById(req.params.userId);
    if (!user) return res.status(404).json({ error: 'User not found.' });
    if (String(user._id) === String(req.user._id) && updates.role && updates.role !== 'admin') {
      return res.status(409).json({ error: 'You cannot remove your own admin role.' });
    }
    const previousState = Object.fromEntries(
      Object.keys(updates).map((field) => [field, user[field]])
    );
    Object.assign(user, updates);
    await user.save();
    await writeAdminAuditLog(req, {
      action: 'user.controls.updated',
      resourceType: 'user',
      resourceId: user._id,
      previousState,
      newState: updates,
    });
    return res.json({
      user: {
        uid: String(user._id),
        role: user.role,
        status: user.status,
        tradingDisabled: user.tradingDisabled,
        withdrawalsDisabled: user.withdrawalsDisabled,
      },
    });
  } catch {
    return res.status(400).json({ error: 'Unable to update account controls.' });
  }
});

router.get('/audit-logs', async (req, res) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 50));
    const [logs, total] = await Promise.all([
      AdminAuditLog.find({})
        .populate('admin', 'name email')
        .populate('actor', 'name email')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      AdminAuditLog.countDocuments(),
    ]);
    return res.json({ logs, page, limit, total, pages: Math.ceil(total / limit) });
  } catch {
    return res.status(500).json({ error: 'Unable to load audit history.' });
  }
});

router.get('/settings/trading', async (_req, res) => {
  try {
    const setting = await SystemSetting.findOne({ key: 'trading' }).lean();
    return res.json({
      settings: { ...defaultTradingSettings, ...(setting?.value || {}) },
      version: setting?.version || 0,
    });
  } catch {
    return res.status(500).json({ error: 'Unable to load trading settings.' });
  }
});


router.get('/trading-session', async (_req, res) => {
  try {
    const setting = await SystemSetting.findOne({ key: 'trading' }).lean();
    const settings = { ...defaultTradingSettings, ...(setting?.value || {}) };
    return res.json({
      active: Boolean(settings.tradingEnabled && !settings.maintenanceMode),
      settings,
    });
  } catch {
    return res.status(500).json({ error: 'Unable to load trading session.' });
  }
});

router.post('/trading-session', async (req, res) => {
  try {
    const active = Boolean(req.body?.active);
    const previousDocument = await SystemSetting.findOne({ key: 'trading' }).lean();
    const previousState = { ...defaultTradingSettings, ...(previousDocument?.value || {}) };
    const nextState = { ...previousState, tradingEnabled: active, maintenanceMode: !active };
    const setting = await SystemSetting.findOneAndUpdate(
      { key: 'trading' },
      { $set: { value: nextState, updatedBy: req.user._id }, $inc: { version: 1 } },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
    );
    await writeAdminAuditLog(req, {
      action: active ? 'trading.session.started' : 'trading.session.stopped',
      resourceType: 'system_setting',
      resourceId: 'trading',
      previousState,
      newState: nextState,
    });
    return res.json({ active, settings: setting.value });
  } catch (error) {
    return res.status(400).json({ error: error.message || 'Unable to change trading session.' });
  }
});

router.patch('/settings/trading', async (req, res) => {
  try {
    const body = req.body || {};
    const booleanFields = [
      'tradingEnabled',
      'newPositionsEnabled',
      'positionClosingEnabled',
      'maintenanceMode',
    ];
    const numberRanges = {
      defaultLeverage: [1, 100],
      maxLeverage: [1, 100],
      minimumOrderUsd: [0, 10000000],
      maximumOrderUsd: [0.01, 1000000000],
      tradingFeeRate: [0, 0.05],
    };
    const updates = {};
    for (const field of booleanFields) {
      if (Object.hasOwn(body, field)) {
        if (typeof body[field] !== 'boolean')
          return res.status(400).json({ error: `${field} must be a boolean.` });
        updates[field] = body[field];
      }
    }
    for (const [field, [minimum, maximum]] of Object.entries(numberRanges)) {
      if (Object.hasOwn(body, field)) {
        const value = Number(body[field]);
        if (!Number.isFinite(value) || value < minimum || value > maximum)
          return res.status(400).json({ error: `${field} is outside allowed limits.` });
        updates[field] = value;
      }
    }
    if (!Object.keys(updates).length)
      return res.status(400).json({ error: 'No supported trading settings provided.' });

    const previousDocument = await SystemSetting.findOne({ key: 'trading' }).lean();
    const previousState = { ...defaultTradingSettings, ...(previousDocument?.value || {}) };
    const nextState = { ...previousState, ...updates };
    if (nextState.defaultLeverage > nextState.maxLeverage)
      return res.status(400).json({ error: 'Default leverage cannot exceed maximum leverage.' });
    if (nextState.minimumOrderUsd > nextState.maximumOrderUsd)
      return res.status(400).json({ error: 'Minimum order cannot exceed maximum order.' });
    const setting = await SystemSetting.findOneAndUpdate(
      { key: 'trading' },
      { $set: { value: nextState, updatedBy: req.user._id }, $inc: { version: 1 } },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
    );
    await writeAdminAuditLog(req, {
      action: 'trading.settings.updated',
      resourceType: 'system_setting',
      resourceId: 'trading',
      previousState,
      newState: nextState,
    });
    return res.json({ settings: setting.value, version: setting.version });
  } catch {
    return res.status(400).json({ error: 'Unable to update trading settings.' });
  }
});

router.get('/announcements', async (req, res) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 25));
    const [announcements, total] = await Promise.all([
      Announcement.find({})
        .populate('createdBy', 'name email')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Announcement.countDocuments(),
    ]);
    return res.json({ announcements, page, limit, total, pages: Math.ceil(total / limit) });
  } catch {
    return res.status(500).json({ error: 'Unable to load announcements.' });
  }
});

router.post('/announcements', async (req, res) => {
  try {
    const body = req.body || {};
    const validTypes = ['global', 'trading', 'maintenance', 'account', 'withdrawal'];
    const validPriorities = ['low', 'normal', 'high', 'urgent'];
    if (
      !String(body.title || '').trim() ||
      !String(body.message || '').trim() ||
      !validTypes.includes(body.type) ||
      !validPriorities.includes(body.priority) ||
      !['all', 'users', 'admins'].includes(body.targetAudience)
    ) {
      return res
        .status(400)
        .json({ error: 'Title, message, type, priority, and audience are required.' });
    }
    const announcement = await Announcement.create({
      title: String(body.title).trim(),
      message: String(body.message).trim(),
      type: body.type,
      priority: body.priority,
      targetAudience: body.targetAudience,
      startsAt: body.startsAt ? new Date(body.startsAt) : new Date(),
      expiresAt: body.expiresAt ? new Date(body.expiresAt) : null,
      active: body.active !== false,
      createdBy: req.user._id,
    });
    await writeAdminAuditLog(req, {
      action: 'announcement.created',
      resourceType: 'announcement',
      resourceId: announcement._id,
      newState: {
        title: announcement.title,
        type: announcement.type,
        priority: announcement.priority,
        active: announcement.active,
      },
    });
    return res.status(201).json({ announcement });
  } catch {
    return res.status(400).json({ error: 'Unable to create announcement.' });
  }
});

router.patch('/announcements/:announcementId', async (req, res) => {
  try {
    const announcement = await Announcement.findById(req.params.announcementId);
    if (!announcement) return res.status(404).json({ error: 'Announcement not found.' });
    const allowed = [
      'title',
      'message',
      'type',
      'priority',
      'targetAudience',
      'startsAt',
      'expiresAt',
      'active',
    ];
    const updates = {};
    for (const field of allowed)
      if (Object.hasOwn(req.body || {}, field)) updates[field] = req.body[field];
    if (!Object.keys(updates).length)
      return res.status(400).json({ error: 'No announcement changes provided.' });
    const previousState = Object.fromEntries(
      Object.keys(updates).map((field) => [field, announcement[field]])
    );
    Object.assign(announcement, updates);
    await announcement.save();
    await writeAdminAuditLog(req, {
      action: 'announcement.updated',
      resourceType: 'announcement',
      resourceId: announcement._id,
      previousState,
      newState: updates,
    });
    return res.json({ announcement });
  } catch {
    return res.status(400).json({ error: 'Unable to update announcement.' });
  }
});

router.get('/kyc', async (_req, res) => {
  try {
    const submissions = await KYCSubmission.find({})
      .select(
        'fullName email phone dob country address identityDocumentType documentWorkflowVersion driversLicenseFile sscFile kycStatus kycMessage adminNote date createdAt'
      )
      .sort({ createdAt: -1 })
      .lean();
    return res.json({
      submissions: submissions.map((submission) => ({
        _id: String(submission._id),
        fullName: submission.fullName,
        email: submission.email,
        phone: submission.phone,
        dob: submission.dob,
        country: submission.country,
        address: submission.address,
        identityDocumentType: submission.identityDocumentType,
        documentWorkflowVersion: submission.documentWorkflowVersion,
        kycStatus: submission.kycStatus,
        kycMessage: submission.kycMessage,
        adminNote: submission.adminNote,
        date: submission.date,
        createdAt: submission.createdAt,
        hasIdentityDocument: Boolean(submission.driversLicenseFile),
        hasSecondaryDocument: Boolean(submission.sscFile),
      })),
    });
  } catch {
    return res.status(500).json({ error: 'Unable to load KYC submissions.' });
  }
});

router.post('/kyc/:submissionId/review', async (req, res) => {
  try {
    const status = String(req.body?.status || '');
    if (!['verified', 'rejected'].includes(status))
      return res.status(400).json({ error: 'KYC status must be verified or rejected.' });
    let message = String(req.body?.message || '').trim();
    if (status === 'rejected') {
      const body = req.body || {};
      const hasStructuredFeedback =
        Object.hasOwn(body, 'rejectionReason') ||
        Object.hasOwn(body, 'resubmissionInstructions');
      if (hasStructuredFeedback) {
        const reason = String(body.rejectionReason || '').trim();
        const instructions = String(body.resubmissionInstructions || '').trim();
        if (!reason || !instructions)
          return res.status(400).json({
            error: 'Provide both a rejection reason and resubmission instructions.',
          });
        if (reason.length > 300 || instructions.length > 600)
          return res.status(400).json({ error: 'KYC review feedback exceeds the allowed length.' });
        message = `Reason for rejection:\n${reason}\n\nWhat to do next:\n${instructions}`;
      }
      if (!message) {
        return res.status(400).json({ error: 'A rejection reason and next steps are required.' });
      }
      if (message.length > 1000)
        return res.status(400).json({ error: 'KYC review feedback exceeds the allowed length.' });
    } else {
      message = (message || 'Your identity verification was approved.').slice(0, 1000);
    }
    const kyc = await KYCSubmission.findById(req.params.submissionId);
    if (!kyc) return res.status(404).json({ error: 'KYC submission not found.' });
    const previousState = { status: kyc.kycStatus, message: kyc.kycMessage };
    kyc.kycStatus = status;
    kyc.kycMessage = message;
    await kyc.save();
    const user = await User.findOneAndUpdate(
      { email: kyc.email },
      { $set: { kycStatus: status, kycUpdatedAt: new Date() } },
      { returnDocument: 'after' }
    );
    await writeAdminAuditLog(req, {
      action: `kyc.${status}`,
      resourceType: 'kyc',
      resourceId: kyc._id,
      previousState,
      newState: { status, message: kyc.kycMessage },
    });
    let notificationWarning = '';
    if (user) {
      try {
        await Notification.create({
          user: user._id,
          type: 'kyc',
          title: `KYC ${status}`,
          message:
            status === 'verified'
              ? 'Your identity verification was approved.'
              : `Your identity verification requires attention. ${kyc.kycMessage}`,
          metadata: { kycId: String(kyc._id), status },
        });
      } catch (error) {
        console.error('Unable to create KYC review notification.', error);
        notificationWarning = 'The review was saved, but the dashboard notification could not be created.';
      }
    }
    return res.json({
      submission: {
        id: String(kyc._id),
        email: kyc.email,
        kycStatus: kyc.kycStatus,
        kycMessage: kyc.kycMessage,
      },
      warning: notificationWarning,
    });
  } catch {
    return res.status(400).json({ error: 'Unable to review KYC submission.' });
  }
});

router.patch('/kyc/:submissionId/note', async (req, res) => {
  try {
    const kyc = await KYCSubmission.findById(req.params.submissionId);
    if (!kyc) return res.status(404).json({ error: 'KYC submission not found.' });
    const previousNote = kyc.adminNote;
    kyc.adminNote = String(req.body?.note || '').slice(0, 1000);
    await kyc.save();
    await writeAdminAuditLog(req, {
      action: 'kyc.note.updated',
      resourceType: 'kyc',
      resourceId: kyc._id,
      previousState: { adminNote: previousNote },
      newState: { adminNote: kyc.adminNote },
    });
    return res.json({ submission: { id: String(kyc._id), adminNote: kyc.adminNote } });
  } catch {
    return res.status(400).json({ error: 'Unable to save KYC note.' });
  }
});

const removeKycDocuments = (kyc) => {
  const uploadsRoot = path.resolve(process.cwd(), 'uploads');
  const warnings = [];
  for (const field of ['driversLicenseFile', 'sscFile']) {
    if (!kyc[field]) continue;
    const absolutePath = path.resolve(process.cwd(), kyc[field]);
    const relativePath = path.relative(uploadsRoot, absolutePath);
    if (relativePath.startsWith('..') || path.isAbsolute(relativePath)) {
      warnings.push(`${field}: stored path is outside the uploads directory.`);
      continue;
    }
    if (!fs.existsSync(absolutePath)) continue;
    try {
      fs.unlinkSync(absolutePath);
    } catch (error) {
      console.error(`Unable to remove KYC upload (${field}).`, error);
      warnings.push(`${field}: document file could not be removed.`);
    }
  }
  return warnings;
};

router.delete('/kyc/reviewed', async (req, res) => {
  try {
    const reviewed = await KYCSubmission.find({
      kycStatus: { $in: ['verified', 'rejected'] },
    }).lean();
    if (!reviewed.length) return res.json({ deletedCount: 0, cleanupWarnings: [] });

    const ids = reviewed.map((submission) => submission._id);
    await KYCSubmission.deleteMany({
      _id: { $in: ids },
      kycStatus: { $in: ['verified', 'rejected'] },
    });
    const remaining = await KYCSubmission.find({ _id: { $in: ids } }).select('_id').lean();
    const remainingIds = new Set(remaining.map((submission) => String(submission._id)));
    const deleted = reviewed.filter(
      (submission) => !remainingIds.has(String(submission._id))
    );
    const cleanupWarnings = [];
    for (const submission of deleted) {
      await writeAdminAuditLog(req, {
        action: 'kyc.deleted',
        resourceType: 'kyc',
        resourceId: submission._id,
        previousState: { email: submission.email, status: submission.kycStatus },
        newState: { deleted: true, bulk: true },
      });
      cleanupWarnings.push(...removeKycDocuments(submission));
    }
    return res.json({ deletedCount: deleted.length, cleanupWarnings });
  } catch (error) {
    console.error('Unable to clear reviewed KYC submissions.', error);
    return res.status(400).json({ error: 'Unable to clear reviewed KYC submissions.' });
  }
});

router.delete('/kyc/:submissionId', async (req, res) => {
  try {
    const kyc = await KYCSubmission.findById(req.params.submissionId).lean();
    if (!kyc) return res.status(404).json({ error: 'KYC submission not found.' });
    if (!['verified', 'rejected'].includes(kyc.kycStatus)) {
      return res.status(409).json({ error: 'Only reviewed KYC submissions can be deleted.' });
    }
    await KYCSubmission.deleteOne({ _id: kyc._id });
    await writeAdminAuditLog(req, {
      action: 'kyc.deleted',
      resourceType: 'kyc',
      resourceId: kyc._id,
      previousState: { email: kyc.email, status: kyc.kycStatus },
      newState: { deleted: true },
    });
    return res.json({ deleted: true, cleanupWarnings: removeKycDocuments(kyc) });
  } catch (error) {
    console.error('Unable to delete KYC submission.', error);
    return res.status(400).json({ error: 'Unable to delete KYC submission.' });
  }
});

router.get('/upgrade-payments', async (_req, res) => {
  try {
    const requests = await UpgradePaymentRequest.find({})
      .sort({ createdAt: -1 })
      .limit(200)
      .populate('user', 'name email accountPlan')
      .lean();
    return res.json({
      requests: requests.map((request) => ({
        ...request,
        userName: request.user?.name || request.userEmail,
        userEmail: request.userEmail || request.user?.email,
        accountPlan: request.user?.accountPlan || 'starter',
      })),
    });
  } catch (error) {
    console.error('Unable to load upgrade payment requests.', error);
    return res.status(500).json({ error: 'Unable to load upgrade payment requests.' });
  }
});

router.patch('/upgrade-payments/:requestId/instructions', async (req, res) => {
  try {
    const request = await UpgradePaymentRequest.findById(req.params.requestId);
    if (!request) return res.status(404).json({ error: 'Upgrade request not found.' });
    if (!['awaiting_instructions', 'awaiting_payment'].includes(request.status)) {
      return res.status(409).json({ error: 'Payment instructions can no longer be changed.' });
    }

    const currency = String(req.body?.currency || '').trim().toUpperCase();
    const network = String(req.body?.network || '').trim();
    const walletAddress = String(req.body?.walletAddress || '').trim();
    if (!Object.hasOwn(networksByCurrency, currency)) {
      return res.status(400).json({ error: 'Choose a supported cryptocurrency.' });
    }
    if (!networksByCurrency[currency].includes(network)) {
      return res.status(400).json({ error: 'Choose a network supported for this cryptocurrency.' });
    }
    if (walletAddress.length < 16 || walletAddress.length > 200) {
      return res.status(400).json({ error: 'Enter a valid wallet address between 16 and 200 characters.' });
    }

    const previousState = {
      currency: request.paymentCurrency,
      network: request.paymentNetwork,
      walletAddress: request.walletAddress,
      status: request.status,
    };
    request.paymentCurrency = currency;
    request.paymentNetwork = network;
    request.walletAddress = walletAddress;
    request.status = 'awaiting_payment';
    await request.save();
    await writeAdminAuditLog(req, {
      action: 'upgrade.payment_instructions.updated',
      resourceType: 'upgrade_payment',
      resourceId: request._id,
      previousState,
      newState: { currency, network, walletAddress, status: request.status },
    });
    return res.json({ request });
  } catch (error) {
    console.error('Unable to update upgrade payment instructions.', error);
    return res.status(400).json({ error: 'Unable to update payment instructions.' });
  }
});

router.patch('/upgrade-payments/:requestId/decision', async (req, res) => {
  try {
    const status = String(req.body?.status || '').trim();
    const adminMessage = String(req.body?.message || '').trim().slice(0, 1000);
    if (!['confirmed', 'rejected'].includes(status)) {
      return res.status(400).json({ error: 'Decision must be confirmed or rejected.' });
    }
    if (status === 'rejected' && !adminMessage) {
      return res.status(400).json({ error: 'Provide a reason when rejecting a reported payment.' });
    }

    const request = await UpgradePaymentRequest.findById(req.params.requestId);
    if (!request) return res.status(404).json({ error: 'Upgrade request not found.' });
    if (request.status !== 'payment_reported') {
      return res.status(409).json({ error: 'Only reported payments can be reviewed.' });
    }
    const user = await User.findById(request.user);
    if (!user) return res.status(404).json({ error: 'The account for this request no longer exists.' });

    const previousState = { status: request.status, accountPlan: user.accountPlan };
    request.status = status;
    request.adminMessage = adminMessage;
    await request.save();
    if (status === 'confirmed') {
      user.accountPlan = request.planId;
      user.accountPlanUpdatedAt = new Date();
      await user.save();
    }
    await writeAdminAuditLog(req, {
      action: `upgrade.payment.${status}`,
      resourceType: 'upgrade_payment',
      resourceId: request._id,
      previousState,
      newState: { status, accountPlan: user.accountPlan, message: adminMessage },
    });
    await Notification.create({
      user: user._id,
      type: 'account',
      title: status === 'confirmed' ? 'Account upgrade confirmed' : 'Upgrade payment needs attention',
      message:
        status === 'confirmed'
          ? `Your ${request.planName} account upgrade has been confirmed.`
          : `Your reported upgrade payment needs attention. ${adminMessage}`,
      metadata: { upgradeRequestId: String(request._id), status },
    });
    return res.json({ request, accountPlan: user.accountPlan });
  } catch (error) {
    console.error('Unable to decide upgrade payment request.', error);
    return res.status(400).json({ error: 'Unable to update the upgrade request.' });
  }
});

router.get('/kyc/:submissionId/document/:field', async (req, res) => {
  try {
    const fieldMap = { identity: 'driversLicenseFile', secondary: 'sscFile' };
    const field = fieldMap[req.params.field];
    if (!field) return res.status(404).json({ error: 'Document not found.' });
    const kyc = await KYCSubmission.findById(req.params.submissionId).select(field).lean();
    if (!kyc?.[field]) return res.status(404).json({ error: 'Document not found.' });
    const uploadsRoot = path.resolve(process.cwd(), 'uploads');
    const absolutePath = path.resolve(process.cwd(), kyc[field]);
    const relativePath = path.relative(uploadsRoot, absolutePath);
    if (
      relativePath.startsWith('..') ||
      path.isAbsolute(relativePath) ||
      !fs.existsSync(absolutePath)
    ) {
      return res.status(404).json({ error: 'Document not found.' });
    }
    await writeAdminAuditLog(req, {
      action: 'kyc.document.viewed',
      resourceType: 'kyc',
      resourceId: kyc._id,
      newState: { documentField: req.params.field },
    });
    res.setHeader('Cache-Control', 'private, no-store');
    return res.sendFile(absolutePath);
  } catch {
    return res.status(400).json({ error: 'Unable to open KYC document.' });
  }
});

router.get('/markets', async (_req, res) => {
  try {
    const assets = await MarketAsset.find({}).sort({ symbol: 1 }).lean();
    return res.json({ assets, tradingMode: 'demo', priceSource: 'simulated/admin-controlled' });
  } catch {
    return res.status(500).json({ error: 'Unable to load markets.' });
  }
});

router.patch('/markets/:symbol', async (req, res) => {
  try {
    const symbol = String(req.params.symbol || '')
      .trim()
      .toUpperCase();
    const allowed = [
      'name',
      'price',
      'bid',
      'ask',
      'enabled',
      'spreadBps',
      'minQuantity',
      'maxQuantity',
      'maxLeverage',
    ];
    const body = req.body || {};
    const fields = allowed.filter((field) => Object.hasOwn(body, field));
    if (!fields.length)
      return res.status(400).json({ error: 'No supported market changes provided.' });

    const asset = await MarketAsset.findOne({ symbol });
    if (!asset) return res.status(404).json({ error: 'Market not found.' });
    const previousState = Object.fromEntries(fields.map((field) => [field, asset[field]]));

    for (const field of fields) {
      if (field === 'name') {
        if (typeof body.name !== 'string' || !body.name.trim())
          return res.status(400).json({ error: 'Market name cannot be empty.' });
        asset.name = body.name.trim();
      } else if (field === 'enabled') {
        if (typeof body.enabled !== 'boolean')
          return res.status(400).json({ error: 'enabled must be a boolean.' });
        asset.enabled = body.enabled;
      } else {
        const value = Number(body[field]);
        if (!Number.isFinite(value) || value < 0)
          return res.status(400).json({ error: `${field} must be a non-negative number.` });
        asset[field] = value;
      }
    }

    if (asset.price <= 0 || asset.bid <= 0 || asset.ask <= 0 || asset.bid > asset.ask) {
      return res
        .status(400)
        .json({ error: 'Price, bid, and ask must be positive and bid cannot exceed ask.' });
    }
    if (asset.minQuantity > asset.maxQuantity || asset.maxLeverage < 1 || asset.maxLeverage > 100) {
      return res.status(400).json({ error: 'Market quantity or leverage limits are invalid.' });
    }

    asset.priceUpdatedAt = new Date();
    await asset.save();
    await writeAdminAuditLog(req, {
      action: 'market.configuration.updated',
      resourceType: 'market',
      resourceId: symbol,
      previousState,
      newState: Object.fromEntries(fields.map((field) => [field, asset[field]])),
    });
    return res.json({ asset, tradingMode: 'demo', priceSource: 'simulated/admin-controlled' });
  } catch {
    return res.status(400).json({ error: 'Unable to update market configuration.' });
  }
});

router.get('/orders', async (req, res) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 25));
    const query = {};
    const status = String(req.query.status || '').trim();
    const symbol = String(req.query.symbol || '')
      .trim()
      .toUpperCase();
    if (['pending', 'filled', 'cancelled', 'rejected'].includes(status)) query.status = status;
    if (symbol) query.symbol = symbol;
    const [total, orders] = await Promise.all([
      TradeOrder.countDocuments(query),
      TradeOrder.find(query)
        .populate('user', 'name email')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
    ]);
    return res.json({ orders, page, limit, total, pages: Math.ceil(total / limit) });
  } catch {
    return res.status(500).json({ error: 'Unable to load orders.' });
  }
});

router.get('/positions', async (req, res) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 25));
    const query = {};
    const status = String(req.query.status || '').trim();
    if (['open', 'closed'].includes(status)) query.status = status;
    const [total, positions] = await Promise.all([
      Position.countDocuments(query),
      Position.find(query)
        .populate('user', 'name email')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
    ]);
    const symbols = [
      ...new Set(
        positions
          .filter((position) => position.status === 'open')
          .map((position) => position.symbol)
      ),
    ];
    const markets = await MarketAsset.find({ symbol: { $in: symbols } }).lean();
    const marketBySymbol = new Map(markets.map((market) => [market.symbol, market]));
    const rows = positions.map((position) => {
      const market = marketBySymbol.get(position.symbol);
      const currentPrice = market ? (position.side === 'long' ? market.bid : market.ask) : null;
      const unrealizedPnl =
        position.status === 'open' && currentPrice !== null
          ? (position.side === 'long'
              ? currentPrice - position.averageEntryPrice
              : position.averageEntryPrice - currentPrice) * position.quantity
          : 0;
      return { ...position, currentPrice, unrealizedPnl };
    });
    return res.json({
      positions: rows,
      page,
      limit,
      total,
      pages: Math.ceil(total / limit),
      tradingMode: 'demo',
    });
  } catch {
    return res.status(500).json({ error: 'Unable to load positions.' });
  }
});

router.post('/positions/:positionId/close', async (req, res) => {
  try {
    const result = await closePositionAsAdmin(req.params.positionId, req);
    let copySummary = { copied: 0, failed: 0 };
    if (!result.alreadyClosed) {
      try {
        copySummary = await copyTraderPositionClose(result.position);
      } catch (error) {
        console.error('Admin copied-position close dispatch failed:', error.message);
        copySummary = {
          copied: 0,
          failed: 0,
          error: 'The position closed, but copied position updates could not be completed.',
        };
      }
    }
    return res.json({
      ...result,
      copySummary,
      message: result.alreadyClosed
        ? 'Position was already closed.'
        : 'Position closed and settled.',
    });
  } catch (error) {
    return res
      .status(error.status || 400)
      .json({ error: error.message || 'Unable to close position.' });
  }
});

router.get('/accounts', async (req, res) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 25));
    const [total, accounts] = await Promise.all([
      TradingAccount.countDocuments(),
      TradingAccount.find({})
        .populate('user', 'name email status tradingDisabled withdrawalsDisabled')
        .sort({ updatedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
    ]);
    return res.json({ accounts, page, limit, total, pages: Math.ceil(total / limit) });
  } catch {
    return res.status(500).json({ error: 'Unable to load trading accounts.' });
  }
});


router.post('/accounts/:accountId/fund', async (req, res) => {
  try {
    const amount = Number(req.body?.amount);
    const mode = String(req.body?.mode || 'add').toLowerCase();
    if (!Number.isFinite(amount) || amount < 0) {
      return res.status(400).json({ error: 'Funding amount must be a valid non-negative number.' });
    }
    if (!['add', 'set'].includes(mode)) {
      return res.status(400).json({ error: 'Funding mode must be add or set.' });
    }

    const account = await TradingAccount.findById(req.params.accountId);
    if (!account) return res.status(404).json({ error: 'Trading account not found.' });
    if (account.status !== 'active') return res.status(409).json({ error: 'Trading account is suspended.' });

    const previousBalance = Number(account.balance || 0);
    const previousAccountType = account.accountType;
    const nextBalance = mode === 'set' ? amount : previousBalance + amount;
    if (nextBalance < Number(account.reservedMargin || 0)) {
      return res.status(409).json({ error: 'Balance cannot be below reserved margin.' });
    }

    account.balance = nextBalance;
    account.accountType = 'live';
    await account.save();

    await TransactionLedger.create({
      user: account.user,
      account: account._id,
      type: 'admin_adjustment',
      amount: nextBalance - previousBalance,
      currency: account.currency || 'USD',
      previousBalance,
      resultingBalance: nextBalance,
      referenceType: 'trading_account_funding',
      referenceId: String(account._id),
      idempotencyKey: `admin-fund:${account._id}:${Date.now()}:${Math.random().toString(36).slice(2, 9)}`,
      description: mode === 'set' ? 'Administrator set live trading account balance.' : 'Administrator funded live trading account.',
      performedBy: req.user._id,
    });

    await writeAdminAuditLog(req, {
      action: 'trading.account.funded',
      resourceType: 'trading_account',
      resourceId: account._id,
      previousState: { balance: previousBalance, accountType: previousAccountType },
      newState: { balance: nextBalance, accountType: 'live', mode },
    });

    return res.json({ account });
  } catch (error) {
    return res.status(400).json({ error: error.message || 'Unable to fund trading account.' });
  }
});


router.post('/users/:userId/funds', async (req, res) => {
  try {
    const user = await User.findById(req.params.userId);
    if (!user) return res.status(404).json({ error: 'User not found.' });
    const currency = String(req.body?.currency || 'USD').trim().toUpperCase();
    const amount = Number(req.body?.amount);
    const mode = String(req.body?.mode || 'add').toLowerCase();
    if (!/^[A-Z0-9]{2,12}$/.test(currency)) return res.status(400).json({ error: 'Invalid currency.' });
    if (!Number.isFinite(amount) || amount < 0) return res.status(400).json({ error: 'Amount must be a valid non-negative number.' });
    if (!['add', 'set'].includes(mode)) return res.status(400).json({ error: 'Mode must be add or set.' });

    let account = await FundsAccount.findOne({ user: user._id, currency });
    if (!account) account = await FundsAccount.create({ user: user._id, currency, availableBalance: 0 });
    if (account.status !== 'active') return res.status(409).json({ error: 'Funds account is suspended.' });

    const previousBalance = Number(account.availableBalance || 0);
    const nextBalance = mode === 'set' ? amount : previousBalance + amount;
    if (nextBalance < Number(account.reservedBalance || 0)) {
      return res.status(409).json({ error: 'Available balance cannot be below reserved balance.' });
    }
    account.availableBalance = nextBalance;
    await account.save();

    await TransactionLedger.create({
      user: user._id,
      fundsAccount: account._id,
      balanceType: 'available',
      type: 'admin_adjustment',
      amount: nextBalance - previousBalance,
      currency,
      previousBalance,
      resultingBalance: nextBalance,
      referenceType: 'funds_account_adjustment',
      referenceId: String(account._id),
      idempotencyKey: `admin-funds:${account._id}:${Date.now()}:${Math.random().toString(36).slice(2, 9)}`,
      description: mode === 'set' ? `Administrator set ${currency} account balance.` : `Administrator adjusted ${currency} account balance.`,
      performedBy: req.user._id,
    });
    await writeAdminAuditLog(req, {
      action: 'funds.account.adjusted',
      resourceType: 'funds_account',
      resourceId: account._id,
      previousState: { currency, availableBalance: previousBalance },
      newState: { currency, availableBalance: nextBalance, mode },
    });
    return res.json({ account });
  } catch (error) {
    return res.status(400).json({ error: error.message || 'Unable to adjust funds account.' });
  }
});

router.get('/funds-accounts', async (req, res) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 25));
    const [total, accounts] = await Promise.all([
      FundsAccount.countDocuments(),
      FundsAccount.find({})
        .populate('user', 'name email status withdrawalsDisabled')
        .sort({ updatedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
    ]);
    return res.json({ accounts, page, limit, total, pages: Math.ceil(total / limit) });
  } catch {
    return res.status(500).json({ error: 'Unable to load funds accounts.' });
  }
});

router.get('/ledger', async (req, res) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 50));
    const query = {};
    const type = String(req.query.type || '').trim();
    const userId = String(req.query.userId || '').trim();
    if (type) query.type = type;
    if (userId) query.user = userId;
    const [entries, total] = await Promise.all([
      TransactionLedger.find(query)
        .populate('user', 'name email')
        .populate('performedBy', 'name email')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      TransactionLedger.countDocuments(query),
    ]);
    return res.json({ entries, page, limit, total, pages: Math.ceil(total / limit) });
  } catch {
    return res.status(500).json({ error: 'Unable to load transaction ledger.' });
  }
});

router.get('/deposits', async (req, res) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 25));
    const query = {};
    const status = String(req.query.status || '').trim();
    if (['pending', 'approved', 'rejected', 'cancelled'].includes(status)) query.status = status;
    const [deposits, total] = await Promise.all([
      Deposit.find(query)
        .populate('user', 'name email')
        .populate('reviewedBy', 'name email')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Deposit.countDocuments(query),
    ]);
    return res.json({ deposits, page, limit, total, pages: Math.ceil(total / limit) });
  } catch {
    return res.status(500).json({ error: 'Unable to load deposit requests.' });
  }
});

router.post('/deposits/:depositId/review', async (req, res) => {
  try {
    const status = String(req.body?.status || '');
    if (!['approved', 'rejected'].includes(status))
      return res.status(400).json({ error: 'Deposit status must be approved or rejected.' });
    const deposit = await approveDeposit(req.params.depositId, req, status, req.body?.reviewNote);
    return res.json({ deposit });
  } catch (error) {
    return res
      .status(error.status || 400)
      .json({ error: error.message || 'Unable to review deposit.' });
  }
});

router.get('/withdrawals', async (req, res) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 25));
    const query = {};
    const status = String(req.query.status || '').trim();
    if (
      [
        'pending',
        'authorization_required',
        'processing',
        'approved',
        'declined',
        'cancelled',
      ].includes(status)
    )
      query.status = status;
    const [withdrawals, total] = await Promise.all([
      Withdrawal.find(query)
        .populate('user', 'name email')
        .populate('reviewedBy', 'name email')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Withdrawal.countDocuments(query),
    ]);
    const authorizations = await WithdrawalAuthorization.find({
      withdrawal: { $in: withdrawals.map((withdrawal) => withdrawal._id) },
    })
      .select('withdrawal status expiresAt attempts')
      .lean();
    const authorizationByWithdrawal = new Map(
      authorizations.map((authorization) => [String(authorization.withdrawal), authorization])
    );
    return res.json({
      withdrawals: withdrawals.map((withdrawal) => {
        const authorization = authorizationByWithdrawal.get(String(withdrawal._id));
        return {
          ...withdrawal,
          authorization: authorization
            ? {
                status: authorization.status,
                expiresAt: authorization.expiresAt,
                attempts: authorization.attempts,
                maxAttempts: Math.min(
                  10,
                  Math.max(1, Number(process.env.AUTHORIZATION_CODE_MAX_ATTEMPTS) || 5)
                ),
              }
            : null,
        };
      }),
      page,
      limit,
      total,
      pages: Math.ceil(total / limit),
    });
  } catch {
    return res.status(500).json({ error: 'Unable to load withdrawal requests.' });
  }
});

router.post('/withdrawals/:withdrawalId/review', async (req, res) => {
  try {
    const status = String(req.body?.status || '');
    if (!['approved', 'declined', 'cancelled'].includes(status))
      return res.status(400).json({ error: 'Unsupported withdrawal review status.' });
    const withdrawal = await updateWithdrawalStatus(
      req.params.withdrawalId,
      req,
      status,
      req.body?.reviewNote,
      req.body?.externalTransactionReference
    );
    return res.json({ withdrawal });
  } catch (error) {
    return res
      .status(error.status || 400)
      .json({ error: error.message || 'Unable to review withdrawal.' });
  }
});

router.post('/withdrawals/:withdrawalId/authorization', async (req, res) => {
  try {
    if (req.body?.required === true) {
      const result = await requireWithdrawalAuthorization(req.params.withdrawalId, req);
      return res.json(result);
    }
    if (req.body?.required === false) {
      const withdrawal = await removeWithdrawalAuthorization(req.params.withdrawalId, req);
      return res.json({
        withdrawal: {
          id: String(withdrawal._id),
          status: withdrawal.status,
          authorizationStatus: withdrawal.authorizationStatus,
        },
      });
    }
    return res.status(400).json({ error: 'required must be true or false.' });
  } catch (error) {
    return res
      .status(error.status || 400)
      .json({ error: error.message || 'Unable to update authorization requirement.' });
  }
});

router.post('/notifications', async (req, res) => {
  try {
    const {
      title,
      message,
      type = 'system',
      userId,
      userIds = [],
      audience = 'selected',
    } = req.body || {};
    const allowedTypes = [
      'account',
      'trading',
      'deposit',
      'withdrawal',
      'kyc',
      'support',
      'system',
    ];
    if (
      !String(title || '').trim() ||
      !String(message || '').trim() ||
      !allowedTypes.includes(type)
    ) {
      return res
        .status(400)
        .json({ error: 'A title, message, and valid notification type are required.' });
    }
    let recipients = [];
    if (audience === 'all')
      recipients = await User.find({ status: { $ne: 'locked' } })
        .select('_id')
        .lean();
    else {
      const ids = [
        ...new Set(
          [userId, ...(Array.isArray(userIds) ? userIds : [])].filter(Boolean).map(String)
        ),
      ];
      if (!ids.length) return res.status(400).json({ error: 'Select at least one recipient.' });
      recipients = await User.find({ _id: { $in: ids } })
        .select('_id')
        .lean();
      if (recipients.length !== ids.length)
        return res.status(404).json({ error: 'One or more recipients were not found.' });
    }
    await Notification.insertMany(
      recipients.map((recipient) => ({
        user: recipient._id,
        title: String(title).trim().slice(0, 120),
        message: String(message).trim().slice(0, 2000),
        type,
      }))
    );
    await writeAdminAuditLog(req, {
      action: 'notification.sent',
      resourceType: 'notification',
      resourceId:
        audience === 'all'
          ? 'all-users'
          : recipients.map((recipient) => String(recipient._id)).join(','),
      newState: { type, recipientCount: recipients.length, audience },
    });
    return res.status(201).json({ sent: recipients.length });
  } catch {
    return res.status(500).json({ error: 'Unable to send notifications.' });
  }
});

router.get('/copy-trading/traders', async (req, res) => {
  try {
    const search = String(req.query.search || '').trim();
    const query = search
      ? { $or: [{ displayName: { $regex: search, $options: 'i' } }, { bio: { $regex: search, $options: 'i' } }] }
      : {};
    if (req.query.published === 'true') query.published = true;
    if (req.query.published === 'false') query.published = false;
    const [profiles, users] = await Promise.all([
      TraderProfile.find(query).populate('user', 'name email role status').sort({ createdAt: -1 }).lean(),
      search
        ? User.find({ role: 'trader', status: 'active', name: { $regex: search, $options: 'i' } })
            .select('name email role status')
            .lean()
        : [],
    ]);
    const profileUserIds = new Set(profiles.map((profile) => String(profile.user?._id || profile.user)));
    const extraUsers = users.filter((user) => !profileUserIds.has(String(user._id)));
    const extraProfiles = extraUsers.map((user) => ({
      _id: null,
      user,
      displayName: user.name,
      avatarUrl: '',
      bio: '',
      specialties: [],
      riskLevel: 'medium',
      verified: false,
      published: false,
      createdAt: user.createdAt,
    }));
    return res.json({ traders: [...profiles, ...extraProfiles] });
  } catch {
    return res.status(500).json({ error: 'Unable to load copy-trading profiles.' });
  }
});

router.post('/copy-trading/traders', async (req, res) => {
  try {
    const body = req.body || {};
    const userId = String(body.userId || '').trim();
    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({ error: 'A valid trader user ID is required.' });
    }
    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ error: 'User not found.' });
    if (user.role !== 'trader') return res.status(409).json({ error: 'Assign the Trader role before creating a trader profile.' });
    const displayName = String(body.displayName || user.name || '').trim();
    const bio = String(body.bio || '').trim();
    const avatarUrl = String(body.avatarUrl || '').trim();
    const specialties = Array.isArray(body.specialties)
      ? body.specialties.map((item) => String(item).trim()).filter(Boolean).slice(0, 10)
      : [];
    const riskLevel = ['low', 'medium', 'high'].includes(body.riskLevel) ? body.riskLevel : 'medium';
    if (!displayName || displayName.length > 80 || bio.length > 1000 || avatarUrl.length > 500) {
      return res.status(400).json({ error: 'Provide valid trader profile fields.' });
    }
    if (avatarUrl && !/^https?:\/\//i.test(avatarUrl)) {
      return res.status(400).json({ error: 'Trader image URL must be an HTTP or HTTPS URL.' });
    }
    let profile = await TraderProfile.findOne({ user: user._id });
    const previousState = profile ? profile.toObject() : null;
    if (!profile) profile = new TraderProfile({ user: user._id });
    profile.displayName = displayName;
    profile.bio = bio;
    profile.avatarUrl = avatarUrl;
    profile.specialties = specialties;
    profile.riskLevel = riskLevel;
    profile.verified = Boolean(body.verified);
    profile.published = body.published !== false;
    if (profile.verified) {
      profile.verifiedBy = profile.verifiedBy || req.user._id;
      profile.verifiedAt = profile.verifiedAt || new Date();
    } else {
      profile.verifiedBy = null;
      profile.verifiedAt = null;
    }
    await profile.save();
    await writeAdminAuditLog(req, {
      action: 'copy_trading.trader.saved',
      resourceType: 'trader_profile',
      resourceId: profile._id,
      previousState,
      newState: profile.toObject(),
    });
    return res.status(201).json({ trader: profile });
  } catch (error) {
    return res.status(400).json({ error: error.message || 'Unable to save trader profile.' });
  }
});

router.patch('/copy-trading/traders/:profileId', async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.profileId)) {
      return res.status(400).json({ error: 'Invalid trader profile ID.' });
    }
    const profile = await TraderProfile.findById(req.params.profileId);
    if (!profile) return res.status(404).json({ error: 'Trader profile not found.' });
    const previousState = profile.toObject();
    if (Object.hasOwn(req.body || {}, 'displayName')) profile.displayName = String(req.body.displayName).trim().slice(0, 80);
    if (Object.hasOwn(req.body || {}, 'bio')) profile.bio = String(req.body.bio).trim().slice(0, 1000);
    if (Object.hasOwn(req.body || {}, 'avatarUrl')) profile.avatarUrl = String(req.body.avatarUrl).trim().slice(0, 500);
    if (Object.hasOwn(req.body || {}, 'specialties')) {
      if (!Array.isArray(req.body.specialties)) return res.status(400).json({ error: 'Specialties must be an array.' });
      profile.specialties = req.body.specialties.map((item) => String(item).trim()).filter(Boolean).slice(0, 10);
    }
    if (Object.hasOwn(req.body || {}, 'riskLevel')) {
      if (!['low', 'medium', 'high'].includes(req.body.riskLevel)) return res.status(400).json({ error: 'Invalid risk level.' });
      profile.riskLevel = req.body.riskLevel;
    }
    if (Object.hasOwn(req.body || {}, 'verified')) {
      profile.verified = Boolean(req.body.verified);
      profile.verifiedBy = profile.verified ? req.user._id : null;
      profile.verifiedAt = profile.verified ? (profile.verifiedAt || new Date()) : null;
    }
    if (Object.hasOwn(req.body || {}, 'published')) {
      if (typeof req.body.published !== 'boolean') return res.status(400).json({ error: 'Published must be a boolean.' });
      profile.published = req.body.published;
    }
    await profile.save();
    await writeAdminAuditLog(req, {
      action: 'copy_trading.trader.updated',
      resourceType: 'trader_profile',
      resourceId: profile._id,
      previousState,
      newState: profile.toObject(),
    });
    return res.json({ trader: profile });
  } catch {
    return res.status(400).json({ error: 'Unable to update trader profile.' });
  }
});

router.delete('/copy-trading/traders/:profileId', async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.profileId)) {
      return res.status(400).json({ error: 'Invalid trader profile ID.' });
    }
    const profile = await TraderProfile.findById(req.params.profileId);
    if (!profile) return res.status(404).json({ error: 'Trader profile not found.' });
    const activeConnection = await CopyTrading.exists({
      trader: profile.user,
      status: { $in: ['pending', 'approved', 'active', 'paused'] },
    });
    if (activeConnection) return res.status(409).json({ error: 'Unpublish or stop active copy requests before deleting this profile.' });
    await profile.deleteOne();
    await writeAdminAuditLog(req, {
      action: 'copy_trading.trader.deleted',
      resourceType: 'trader_profile',
      resourceId: profile._id,
      previousState: profile.toObject(),
      newState: null,
    });
    return res.json({ deleted: true });
  } catch {
    return res.status(400).json({ error: 'Unable to delete trader profile.' });
  }
});

router.get('/copy-trading/requests', async (req, res) => {
  try {
    const status = String(req.query.status || '').trim();
    const search = String(req.query.search || '').trim();
    const query = {};
    if (['pending', 'approved', 'active', 'paused', 'stopped', 'rejected'].includes(status)) query.status = status;
    const relations = await CopyTrading.find(query)
      .populate('follower', 'name email')
      .populate('trader', 'name email')
      .populate('reviewedBy', 'name email')
      .sort({ requestedAt: -1, createdAt: -1 })
      .lean();
    const traderIds = relations.map((relation) => relation.trader?._id).filter(Boolean);
    const profiles = await TraderProfile.find({ user: { $in: traderIds } }).lean();
    const profilesByUser = new Map(profiles.map((profile) => [String(profile.user), profile]));
    let result = relations.map((relation) => ({
      ...relation,
      traderProfile: profilesByUser.get(String(relation.trader?._id)) || null,
    }));
    if (search) {
      const needle = search.toLowerCase();
      result = result.filter((relation) =>
        `${relation.follower?.name || ''} ${relation.follower?.email || ''} ${relation.trader?.name || ''}`
          .toLowerCase()
          .includes(needle)
      );
    }
    return res.json({ requests: result });
  } catch {
    return res.status(500).json({ error: 'Unable to load copy-trading requests.' });
  }
});

router.patch('/copy-trading/requests/:requestId/decision', async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.requestId)) {
      return res.status(400).json({ error: 'Invalid copy request ID.' });
    }
    const relation = await CopyTrading.findById(req.params.requestId);
    if (!relation) return res.status(404).json({ error: 'Copy request not found.' });
    if (relation.status !== 'pending') return res.status(409).json({ error: 'Only pending requests can be reviewed.' });
    const decision = String(req.body?.decision || '').toLowerCase();
    if (!['approve', 'reject'].includes(decision)) return res.status(400).json({ error: 'Decision must be approve or reject.' });
    const adminNote = String(req.body?.adminNote || '').trim().slice(0, 1000);
    relation.status = decision === 'approve' ? 'active' : 'rejected';
    relation.adminNote = adminNote;
    relation.reviewedBy = req.user._id;
    relation.approvedAt = decision === 'approve' ? new Date() : null;
    relation.rejectedAt = decision === 'reject' ? new Date() : null;
    await relation.save();
    await writeAdminAuditLog(req, {
      action: `copy_trading.request.${decision === 'approve' ? 'approved' : 'rejected'}`,
      resourceType: 'copy_trading_request',
      resourceId: relation._id,
      previousState: { status: 'pending' },
      newState: { status: relation.status, adminNote },
    });
    return res.json({ request: relation });
  } catch {
    return res.status(400).json({ error: 'Unable to review copy-trading request.' });
  }
});

router.patch('/copy-trading/requests/:requestId/stop', async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.requestId)) {
      return res.status(400).json({ error: 'Invalid copy request ID.' });
    }
    const relation = await CopyTrading.findById(req.params.requestId);
    if (!relation) return res.status(404).json({ error: 'Copy connection not found.' });
    if (!['approved', 'active', 'paused'].includes(relation.status)) {
      return res.status(409).json({ error: 'Only approved or active connections can be stopped.' });
    }
    relation.status = 'stopped';
    relation.adminNote = String(req.body?.adminNote || relation.adminNote || '').trim().slice(0, 1000);
    relation.stoppedAt = new Date();
    relation.reviewedBy = req.user._id;
    await relation.save();
    await writeAdminAuditLog(req, {
      action: 'copy_trading.request.stopped',
      resourceType: 'copy_trading_request',
      resourceId: relation._id,
      previousState: null,
      newState: { status: 'stopped', adminNote: relation.adminNote },
    });
    return res.json({ request: relation });
  } catch {
    return res.status(400).json({ error: 'Unable to stop copy-trading connection.' });
  }
});

router.get('/copy-trading/trades', async (req, res) => {
  try {
    const query = {};
    const status = String(req.query.status || '').trim();
    if (['open', 'completed'].includes(status)) query.status = status;
    if (req.query.userId && mongoose.Types.ObjectId.isValid(req.query.userId)) query.follower = req.query.userId;
    if (req.query.traderId && mongoose.Types.ObjectId.isValid(req.query.traderId)) query.trader = req.query.traderId;
    const trades = await SimulatedCopyTrade.find(query)
      .populate('follower', 'name email')
      .populate('trader', 'name email')
      .sort({ openedAt: -1, createdAt: -1 })
      .lean();
    return res.json({ trades });
  } catch {
    return res.status(500).json({ error: 'Unable to load simulated copy trades.' });
  }
});

router.get('/copy-trading/trades/:tradeId', async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.tradeId)) {
      return res.status(400).json({ error: 'Invalid simulated trade ID.' });
    }
    const trade = await SimulatedCopyTrade.findById(req.params.tradeId)
      .populate('follower', 'name email')
      .populate('trader', 'name email')
      .lean();
    if (!trade) return res.status(404).json({ error: 'Simulated trade not found.' });
    return res.json({ trade });
  } catch {
    return res.status(400).json({ error: 'Unable to load simulated trade.' });
  }
});

router.post('/copy-trading/trades', async (req, res) => {
  try {
    const body = req.body || {};
    const relationshipId = String(body.relationshipId || '').trim();
    if (!mongoose.Types.ObjectId.isValid(relationshipId)) {
      return res.status(400).json({ error: 'A valid approved copy connection is required.' });
    }
    const relationship = await CopyTrading.findById(relationshipId);
    if (!relationship || !['approved', 'active', 'paused'].includes(relationship.status)) {
      return res.status(409).json({ error: 'Simulated trades require an approved copy connection.' });
    }
    const symbol = String(body.symbol || '').trim().toUpperCase();
    const direction = String(body.direction || '').toLowerCase();
    const entryPrice = Number(body.entryPrice);
    const quantity = Number(body.quantity);
    const simulatedAllocation = body.simulatedAllocation == null
      ? relationship.amountPerTrade
      : Number(body.simulatedAllocation);
    if (!symbol || symbol.length > 30 || !['buy', 'sell'].includes(direction)) {
      return res.status(400).json({ error: 'Provide a symbol and buy/sell direction.' });
    }
    if (!Number.isFinite(entryPrice) || entryPrice <= 0 || !Number.isFinite(quantity) || quantity <= 0) {
      return res.status(400).json({ error: 'Entry price and quantity must be greater than zero.' });
    }
    if (!Number.isFinite(simulatedAllocation) || simulatedAllocation < 50 || simulatedAllocation > 100000) {
      return res.status(400).json({ error: 'Simulated allocation must be between 50 and 100000.' });
    }
    const trade = await SimulatedCopyTrade.create({
      follower: relationship.follower,
      trader: relationship.trader,
      relationship: relationship._id,
      symbol,
      direction,
      entryPrice,
      quantity,
      simulatedAllocation,
      administrativeNote: String(body.administrativeNote || '').trim().slice(0, 2000),
      openedAt: body.openedAt ? new Date(body.openedAt) : new Date(),
      createdBy: req.user._id,
      status: 'open',
      outcome: 'pending',
    });
    relationship.copiedTrades = Number(relationship.copiedTrades || 0) + 1;
    relationship.lastCopiedAt = new Date();
    await relationship.save();
    await writeAdminAuditLog(req, {
      action: 'copy_trading.simulated_trade.created',
      resourceType: 'simulated_copy_trade',
      resourceId: trade._id,
      previousState: null,
      newState: trade.toObject(),
    });
    return res.status(201).json({ trade });
  } catch (error) {
    return res.status(400).json({ error: error.message || 'Unable to create simulated copy trade.' });
  }
});

router.patch('/copy-trading/trades/:tradeId/close', async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.tradeId)) {
      return res.status(400).json({ error: 'Invalid simulated trade ID.' });
    }
    const trade = await SimulatedCopyTrade.findById(req.params.tradeId);
    if (!trade) return res.status(404).json({ error: 'Simulated trade not found.' });
    if (trade.status === 'completed') return res.status(409).json({ error: 'This simulated trade is already completed.' });
    const closingPrice = Number(req.body?.closingPrice);
    const outcome = String(req.body?.outcome || '').toLowerCase();
    if (!Number.isFinite(closingPrice) || closingPrice <= 0) return res.status(400).json({ error: 'Closing price must be greater than zero.' });
    if (!['won', 'lost'].includes(outcome)) return res.status(400).json({ error: 'Outcome must be won or lost.' });
    trade.closingPrice = closingPrice;
    trade.closedAt = req.body?.closedAt ? new Date(req.body.closedAt) : new Date();
    trade.outcome = outcome;
    trade.status = 'completed';
    trade.closingNote = String(req.body?.closingNote || '').trim().slice(0, 2000);
    const providedPnl = req.body?.simulatedPnl;
    if (providedPnl !== undefined && providedPnl !== null && providedPnl !== '') {
      const pnl = Number(providedPnl);
      if (!Number.isFinite(pnl)) return res.status(400).json({ error: 'Simulated profit/loss must be a number.' });
      trade.simulatedPnl = pnl;
    } else {
      const directionMultiplier = trade.direction === 'buy' ? 1 : -1;
      trade.simulatedPnl =
        (closingPrice - trade.entryPrice) * trade.quantity * directionMultiplier;
    }
    await trade.save();
    await writeAdminAuditLog(req, {
      action: 'copy_trading.simulated_trade.closed',
      resourceType: 'simulated_copy_trade',
      resourceId: trade._id,
      previousState: { status: 'open', outcome: 'pending' },
      newState: trade.toObject(),
    });
    return res.json({ trade });
  } catch (error) {
    return res.status(400).json({ error: error.message || 'Unable to close simulated trade.' });
  }
});

router.get('/copy-trading/performance', async (_req, res) => {
  try {
    const [pending, approved, rejected, stopped, openTrades, completedTrades, profiles] = await Promise.all([
      CopyTrading.countDocuments({ status: 'pending' }),
      CopyTrading.countDocuments({ status: { $in: ['approved', 'active', 'paused'] } }),
      CopyTrading.countDocuments({ status: 'rejected' }),
      CopyTrading.countDocuments({ status: 'stopped' }),
      SimulatedCopyTrade.countDocuments({ status: 'open' }),
      SimulatedCopyTrade.countDocuments({ status: 'completed' }),
      TraderProfile.countDocuments({ published: true }),
    ]);
    const completed = await SimulatedCopyTrade.find({ status: 'completed' })
      .select('outcome simulatedPnl')
      .lean();
    const wins = completed.filter((trade) => trade.outcome === 'won').length;
    const losses = completed.filter((trade) => trade.outcome === 'lost').length;
    const simulatedPerformance = completed.reduce(
      (sum, trade) => sum + Number(trade.simulatedPnl || 0),
      0
    );
    return res.json({
      overview: {
        publishedTraders: profiles,
        pendingRequests: pending,
        approvedConnections: approved,
        rejectedRequests: rejected,
        stoppedConnections: stopped,
        openSimulatedTrades: openTrades,
        completedSimulatedTrades: completedTrades,
        simulatedWins: wins,
        simulatedLosses: losses,
        overallSimulatedPerformance: simulatedPerformance,
        simulated: true,
      },
    });
  } catch {
    return res.status(500).json({ error: 'Unable to load copy-trading performance.' });
  }
});

router.get('/support', async (req, res) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 25));
    const query = {};
    const status = String(req.query.status || '').trim();
    if (['open', 'pending', 'resolved'].includes(status)) query.status = status;
    const [conversations, total] = await Promise.all([
      SupportConversation.find(query)
        .populate('user', 'name email')
        .populate('assignedTo', 'name email')
        .sort({ escalated: -1, priority: -1, lastMessageAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      SupportConversation.countDocuments(query),
    ]);
    return res.json({
      conversations: conversations.map((conversation) => ({
        ...conversation,
        unreadCount: conversation.messages.filter(
          (message) => message.senderRole === 'user' && !message.readByAdmin
        ).length,
        lastMessage: conversation.messages.at(-1) || null,
      })),
      page,
      limit,
      total,
      pages: Math.ceil(total / limit),
    });
  } catch {
    return res.status(500).json({ error: 'Unable to load support inbox.' });
  }
});

router.get('/support/:conversationId', async (req, res) => {
  try {
    const conversation = await SupportConversation.findById(req.params.conversationId)
      .populate('user', 'name email')
      .lean();
    if (!conversation) return res.status(404).json({ error: 'Support conversation not found.' });
    await SupportConversation.updateOne(
      { _id: conversation._id },
      { $set: { 'messages.$[message].readByAdmin': true } },
      { arrayFilters: [{ 'message.senderRole': 'user' }] }
    );
    return res.json({ conversation });
  } catch {
    return res.status(400).json({ error: 'Unable to load support conversation.' });
  }
});

router.post('/support/:conversationId/messages', handleSupportUpload, async (req, res) => {
  try {
    const text = String(req.body?.text || '').trim();
    if (!text && !req.file) return res.status(400).json({ error: 'Enter a reply or attach a file.' });
    if (text.length > 4000) return res.status(400).json({ error: 'Message must contain 1 to 4000 characters.' });
    const conversation = await SupportConversation.findById(req.params.conversationId);
    if (!conversation) return res.status(404).json({ error: 'Support conversation not found.' });
    conversation.messages.push({
      sender: req.user._id,
      senderRole: 'admin',
      text,
      attachment: supportAttachment(req.file),
      readByUser: false,
    });
    conversation.status = 'pending';
    conversation.escalated = false;
    conversation.mode = 'human';
    conversation.lastMessageAt = new Date();
    await conversation.save();
    await Notification.create({
      user: conversation.user,
      type: 'support',
      title: 'Support replied',
      message: (text || 'Support sent an attachment.').slice(0, 240),
      metadata: { conversationId: String(conversation._id) },
    });
    await writeAdminAuditLog(req, {
      action: 'support.reply.sent',
      resourceType: 'support_conversation',
      resourceId: conversation._id,
      newState: { messageLength: text.length, attachment: Boolean(req.file) },
    });
    return res.status(201).json({ message: conversation.messages.at(-1) });
  } catch (error) {
    if (req.file?.path) fs.rm(req.file.path, { force: true }, () => {});
    return res.status(500).json({ error: error.message || 'Unable to send support reply.' });
  }
});

router.get('/support/:conversationId/attachments/:messageId', async (req, res) => {
  try {
    const conversation = await SupportConversation.findById(req.params.conversationId).lean();
    if (!conversation) return res.status(404).json({ error: 'Support conversation not found.' });
    const message = conversation.messages.find((item) => String(item._id) === String(req.params.messageId));
    if (!message?.attachment?.storagePath) return res.status(404).json({ error: 'Attachment not found.' });
    const absolutePath = path.resolve(message.attachment.storagePath);
    const relative = path.relative(supportUploadsRoot, absolutePath);
    if (relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative) || !fs.existsSync(absolutePath)) return res.status(404).json({ error: 'Attachment not found.' });
    return sendSupportAttachment(res, absolutePath, message.attachment);
  } catch {
    return res.status(400).json({ error: 'Unable to open attachment.' });
  }
});

router.patch('/support/:conversationId', async (req, res) => {
  try {
    const updates = {};
    if (Object.hasOwn(req.body || {}, 'status')) {
      if (!['open', 'pending', 'resolved'].includes(req.body.status))
        return res.status(400).json({ error: 'Invalid support status.' });
      updates.status = req.body.status;
    }
    if (Object.hasOwn(req.body || {}, 'priority')) {
      if (!['low', 'normal', 'high'].includes(req.body.priority))
        return res.status(400).json({ error: 'Invalid support priority.' });
      updates.priority = req.body.priority;
    }
    if (Object.hasOwn(req.body || {}, 'escalated')) {
      if (typeof req.body.escalated !== 'boolean')
        return res.status(400).json({ error: 'escalated must be a boolean.' });
      updates.escalated = req.body.escalated;
      updates.mode = req.body.escalated ? 'escalation' : 'deescalation';
    }
    if (Object.hasOwn(req.body || {}, 'mode')) {
      if (!['normal', 'deescalation', 'escalation', 'human'].includes(req.body.mode))
        return res.status(400).json({ error: 'Invalid support mode.' });
      updates.mode = req.body.mode;
      if (req.body.mode === 'escalation') updates.escalated = true;
      if (req.body.mode === 'normal' || req.body.mode === 'deescalation' || req.body.mode === 'human') updates.escalated = req.body.mode === 'escalation';
    }
    if (!Object.keys(updates).length)
      return res.status(400).json({ error: 'No supported support controls provided.' });
    const conversation = await SupportConversation.findById(req.params.conversationId);
    if (!conversation) return res.status(404).json({ error: 'Support conversation not found.' });
    const previousState = Object.fromEntries(
      Object.keys(updates).map((field) => [field, conversation[field]])
    );
    Object.assign(conversation, updates);
    await conversation.save();
    await writeAdminAuditLog(req, {
      action: 'support.conversation.updated',
      resourceType: 'support_conversation',
      resourceId: conversation._id,
      previousState,
      newState: updates,
    });
    return res.json({
      conversation: {
        id: String(conversation._id),
        status: conversation.status,
        priority: conversation.priority,
        escalated: conversation.escalated,
        mode: conversation.mode,
      },
    });
  } catch {
    return res.status(400).json({ error: 'Unable to update support conversation.' });
  }
});

export default router;
