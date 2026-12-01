const fs = require('fs');
const path = require('path');
const multer = require('multer');
const User = require('../models/User');
const Trade = require('../models/Trade');
const Transaction = require('../models/Transaction');
const Notification = require('../models/Notification');
const CopyTrading = require('../models/CopyTrading');
const DashboardControlConfig = require('../models/DashboardControlConfig');
const { generateUniqueReferralCode } = require('../utils/referralCode');

const DEFAULT_DASHBOARD_CONTROL = {
  sidebarHelpTitle: 'Need Help?',
  sidebarHelpBody: 'Our support team is available 24/7',
  sidebarHelpActionLabel: 'Contact Support',
};

const getOrCreateDashboardControl = async () => {
  let config = await DashboardControlConfig.findOne().sort({ createdAt: -1 });
  if (!config) config = await DashboardControlConfig.create({ signupEnabled: true });
  return config;
};

const uploadDirectory = path.resolve(__dirname, '..', '..', 'uploads');

if (!fs.existsSync(uploadDirectory)) {
  fs.mkdirSync(uploadDirectory, { recursive: true });
}

const profileImageStorage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDirectory),
  filename: (req, file, cb) =>
    cb(null, `profile-${Date.now()}-${file.originalname.replace(/\s+/g, '_')}`),
});

const profileImageUpload = multer({
  storage: profileImageStorage,
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const validMime = ['image/jpeg', 'image/png', 'image/webp'];
    if (!validMime.includes(file.mimetype)) {
      return cb(new Error('Only JPG, PNG, and WEBP are allowed.'));
    }
    cb(null, true);
  },
});

const getMe = async (req, res) => {
  const user = await User.findById(req.user._id).select('-password -twoFactorSecret');
  res.json(user);
};

const updateProfile = async (req, res) => {
  const updates = req.body;
  const user = await User.findById(req.user._id);

  if (updates.firstName !== undefined) user.firstName = String(updates.firstName || '').trim();
  if (updates.lastName !== undefined) user.lastName = String(updates.lastName || '').trim();
  const mergedFullName = `${user.firstName || ''} ${user.lastName || ''}`.trim();
  user.fullName = updates.fullName || mergedFullName || user.fullName;

  if (updates.username !== undefined) {
    const normalizedUsername = String(updates.username || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, '');
    if (normalizedUsername.length < 3) {
      return res.status(400).json({ message: 'Username must be at least 3 characters.' });
    }

    const exists = await User.exists({
      username: normalizedUsername,
      _id: { $ne: user._id },
    });
    if (exists) return res.status(400).json({ message: 'Username already exists.' });
    user.username = normalizedUsername;
  }

  if (updates.accountType && ['standard', 'pro', 'enterprise'].includes(updates.accountType)) {
    user.accountType = updates.accountType;
  }

  user.profile = { ...user.profile, ...(updates.profile || {}) };
  await user.save();

  res.json({ message: 'Profile updated.', user });
};

const updateProfileImage = async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ message: 'Profile image is required.' });
  }

  const user = await User.findById(req.user._id);
  user.profile = {
    ...user.profile,
    profileImageUrl: `/uploads/${req.file.filename}`,
  };
  await user.save();

  res.json({
    message: 'Profile image updated.',
    profileImageUrl: user.profile.profileImageUrl,
    user,
  });
};

const toggleBot = async (req, res) => {
  const { enabled, strategy, maxDailyTrades } = req.body;
  const user = await User.findById(req.user._id);
  user.botSettings = {
    enabled,
    strategy: strategy || user.botSettings.strategy,
    maxDailyTrades: maxDailyTrades || user.botSettings.maxDailyTrades,
  };
  await user.save();

  res.json({ message: 'Bot settings updated.', botSettings: user.botSettings });
};

const getReferralsSummary = async (req, res) => {
  const me = await User.findById(req.user._id).select(
    'fullName email referralCode referredBy isSuspended'
  );

  if (!me) return res.status(404).json({ message: 'User not found.' });

  const [sponsor, referrals, referralTransactions] = await Promise.all([
    me.referredBy
      ? User.findById(me.referredBy).select('fullName email referralCode')
      : Promise.resolve(null),
    User.find({ referredBy: me._id })
      .select('fullName email isEmailVerified isSuspended createdAt')
      .sort({ createdAt: -1 }),
    Transaction.find({ user: me._id, type: 'referral_bonus' }).select('amount status createdAt'),
  ]);

  const completedStatuses = new Set(['approved', 'completed']);
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

  const referralRows = referrals.map((item) => ({
    id: item._id,
    clientName: item.fullName || item.email,
    refLevel: 1,
    parent: me.fullName || 'Direct',
    clientStatus: item.isSuspended ? 'Suspended' : item.isEmailVerified ? 'Verified' : 'Pending',
    dateRegistered: item.createdAt,
  }));

  const earnings = referralTransactions.reduce(
    (acc, item) => {
      const amount = Number(item.amount || 0);
      if (completedStatuses.has(item.status)) {
        acc.total += amount;
        if (new Date(item.createdAt) >= monthStart) acc.thisMonth += amount;
      } else if (item.status === 'pending') {
        acc.pending += amount;
      }
      return acc;
    },
    { total: 0, pending: 0, thisMonth: 0 }
  );

  const verifiedCount = referralRows.filter((item) => item.clientStatus === 'Verified').length;

  if (!me.referralCode) {
    me.referralCode = await generateUniqueReferralCode(User, 8);
    await me.save();
  }

  const clientUrl = String(process.env.CLIENT_URL || 'http://localhost:3000').replace(/\/$/, '');
  const referralCode = me.referralCode;

  res.json({
    referralLink: `${clientUrl}/register?ref=${encodeURIComponent(referralCode)}`,
    referralCode,
    referralId: me.fullName || referralCode,
    sponsor: sponsor
      ? {
          fullName: sponsor.fullName,
          email: sponsor.email,
          referralCode: sponsor.referralCode,
        }
      : null,
    stats: {
      totalReferrals: referralRows.length,
      verifiedReferrals: verifiedCount,
      referralEarnings: Number(earnings.total.toFixed(2)),
      pendingEarnings: Number(earnings.pending.toFixed(2)),
      monthlyEarnings: Number(earnings.thisMonth.toFixed(2)),
      conversionRate:
        referralRows.length > 0
          ? Number(((verifiedCount / referralRows.length) * 100).toFixed(2))
          : 0,
    },
    referrals: referralRows,
  });
};

const getDashboard = async (req, res) => {
  const [recentTrades, recentTransactions, notifications, copying, dashboardControl] =
    await Promise.all([
      Trade.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(10),
      Transaction.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(10),
      Notification.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(10),
      CopyTrading.find({ follower: req.user._id, status: 'active' }).populate(
        'trader',
        'fullName email'
      ),
      getOrCreateDashboardControl(),
    ]);

  const portfolioSeries = recentTrades
    .slice()
    .reverse()
    .map((trade, i) => ({ x: i + 1, y: Number((10000 + trade.pnl).toFixed(2)) }));

  res.json({
    balances: req.user.balances,
    portfolioSeries,
    recentTrades,
    recentTransactions,
    notifications,
    activeCopyRelationships: copying,
    dashboardControl: {
      sidebarHelpTitle:
        dashboardControl.sidebarHelpTitle || DEFAULT_DASHBOARD_CONTROL.sidebarHelpTitle,
      sidebarHelpBody:
        dashboardControl.sidebarHelpBody || DEFAULT_DASHBOARD_CONTROL.sidebarHelpBody,
      sidebarHelpActionLabel:
        dashboardControl.sidebarHelpActionLabel || DEFAULT_DASHBOARD_CONTROL.sidebarHelpActionLabel,
    },
  });
};

module.exports = {
  getMe,
  updateProfile,
  updateProfileImage,
  profileImageUpload,
  toggleBot,
  getReferralsSummary,
  getDashboard,
};
