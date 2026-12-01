const User = require('../models/User');
const Transaction = require('../models/Transaction');
const Signal = require('../models/Signal');
const Notification = require('../models/Notification');
const ActivityLog = require('../models/ActivityLog');
const Competition = require('../models/Competition');
const SupportTicket = require('../models/SupportTicket');
const TradingPlatformConfig = require('../models/TradingPlatformConfig');
const TraderProfile = require('../models/TraderProfile');
const BotTradingConfig = require('../models/BotTradingConfig');
const DashboardControlConfig = require('../models/DashboardControlConfig');
const { getIO } = require('../config/socket');

const DEFAULT_PLATFORM_CONFIG = {
  marketSymbols: ['BTCUSD', 'ETHUSD', 'BNBUSD', 'SOLUSD', 'XRPUSD', 'USDTUSD'],
  cryptoWatchlist: ['BTCUSD', 'ETHUSD', 'BNBUSD', 'SOLUSD'],
  stockWatchlist: ['AAPL', 'MSFT', 'GOOG', 'AMZN'],
  spotlightCrypto: ['BTCUSD', 'ETHUSD', 'BNBUSD'],
  spotlightStocks: ['AAPL', 'MSFT', 'GOOG'],
};

const DEFAULT_BOT_CONFIG = {
  enabled: true,
  autoExecutionEnabled: true,
  minConfidence: 72,
  maxRiskPerTrade: 2.5,
  dailyTradeCap: 12,
  cooldownMinutes: 12,
  slippageBps: 12,
  preferredSymbols: ['BTCUSD', 'ETHUSD', 'SOLUSD', 'XRPUSD'],
  allowedStrategies: ['momentum', 'breakout', 'mean_reversion', 'scalping', 'swing'],
  statusMessage: 'Bot grid is healthy. Execution latency is within target limits.',
};

const DEFAULT_DASHBOARD_CONTROL = {
  signupEnabled: true,
  defaultAccountType: 'standard',
  welcomeTitle: 'Welcome to SwiftTrade',
  welcomeBody: 'Your account is now active. Explore your dashboard and trading tools.',
  clientIdTitle: 'Your Client ID',
  clientIdBodyTemplate:
    'Your account ID is {{clientId}}. Keep this for support and verification requests.',
  referralTitle: 'Referral Program Activated',
  referralBodyTemplate:
    'Your referral code is {{referralCode}}. Visit the Referrals page to copy and share your link instantly.',
  sidebarHelpTitle: 'Need Help?',
  sidebarHelpBody: 'Our support team is available 24/7',
  sidebarHelpActionLabel: 'Contact Support',
};

const sanitizeSymbols = (list = []) =>
  Array.from(
    new Set(
      (Array.isArray(list) ? list : [])
        .map((item) =>
          String(item || '')
            .trim()
            .toUpperCase()
        )
        .filter(Boolean)
    )
  );

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

const traderSeedMetrics = (seed, fullName = '') => {
  const base = seed + (fullName.length || 1) * 11;
  return {
    rating: Number((4 + (base % 10) * 0.1).toFixed(1)),
    winRate: Number((55 + (base % 33) * 0.7).toFixed(2)),
    riskLevel: ['low', 'medium', 'high'][base % 3],
    followers: 1000 + ((base * 337) % 9001),
    totalTrades: 150 + ((base * 37) % 4200),
    totalProfit: Number((12000 + ((base * 719) % 350000)).toFixed(2)),
    monthlyReturn: Number((7 + (base % 26) * 0.63).toFixed(2)),
    avgHoldHours: Number((3 + (base % 43) * 0.85).toFixed(1)),
    maxDrawdown: Number((2 + (base % 20) * 0.6).toFixed(2)),
    sharpeRatio: Number((1 + (base % 24) * 0.07).toFixed(2)),
  };
};

const upsertTraderProfile = async (userDoc, payload = {}, seed = 1) => {
  const defaults = traderSeedMetrics(seed, userDoc.fullName || '');
  const update = {
    displayName: payload.displayName || userDoc.fullName || '',
    avatarUrl: payload.avatarUrl || userDoc.profile?.profileImageUrl || '',
    bio:
      payload.bio ||
      `${userDoc.fullName || 'Trader'} uses structured execution with strict risk management.`,
    specialties: Array.isArray(payload.specialties)
      ? payload.specialties.map((item) => String(item).trim()).filter(Boolean)
      : ['Scalping', 'Momentum'],
    rating: Number(payload.rating ?? defaults.rating),
    winRate: Number(payload.winRate ?? defaults.winRate),
    riskLevel: payload.riskLevel || defaults.riskLevel,
    followers: Number(payload.followers ?? defaults.followers),
    totalTrades: Number(payload.totalTrades ?? defaults.totalTrades),
    totalProfit: Number(payload.totalProfit ?? defaults.totalProfit),
    monthlyReturn: Number(payload.monthlyReturn ?? defaults.monthlyReturn),
    avgHoldHours: Number(payload.avgHoldHours ?? defaults.avgHoldHours),
    maxDrawdown: Number(payload.maxDrawdown ?? defaults.maxDrawdown),
    sharpeRatio: Number(payload.sharpeRatio ?? defaults.sharpeRatio),
  };

  const profile = await TraderProfile.findOneAndUpdate(
    { user: userDoc._id },
    { ...update, followers: clamp(update.followers, 1000, 10000) },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );

  return profile;
};

const getOrCreatePlatformConfig = async () => {
  let config = await TradingPlatformConfig.findOne().sort({ createdAt: -1 });
  if (!config) {
    config = await TradingPlatformConfig.create(DEFAULT_PLATFORM_CONFIG);
  }
  return config;
};

const sanitizeStringList = (list = [], { upper = true } = {}) =>
  Array.from(
    new Set(
      (Array.isArray(list) ? list : [])
        .map((item) => String(item || '').trim())
        .filter(Boolean)
        .map((item) => (upper ? item.toUpperCase() : item.toLowerCase()))
    )
  );

const getOrCreateBotTradingConfig = async () => {
  let config = await BotTradingConfig.findOne().sort({ createdAt: -1 });
  if (!config) {
    config = await BotTradingConfig.create(DEFAULT_BOT_CONFIG);
  }
  return config;
};

const getOrCreateDashboardControlConfig = async () => {
  let config = await DashboardControlConfig.findOne().sort({ createdAt: -1 });
  if (!config) {
    config = await DashboardControlConfig.create(DEFAULT_DASHBOARD_CONTROL);
  }
  return config;
};

const getOverview = async (req, res) => {
  const [users, pendingKyc, pendingTx, signals, logs, queuedTickets] = await Promise.all([
    User.countDocuments(),
    User.countDocuments({ kycStatus: 'pending' }),
    Transaction.countDocuments({ status: 'pending' }),
    Signal.countDocuments(),
    ActivityLog.find().sort({ createdAt: -1 }).limit(25),
    SupportTicket.countDocuments({
      status: { $in: ['queued', 'assigned', 'awaiting_user', 'awaiting_admin'] },
    }),
  ]);

  res.json({ users, pendingKyc, pendingTx, signals, queuedTickets, recentActivity: logs });
};

const emitSupportTicket = (ticket) => {
  const io = getIO();
  if (!io || !ticket) return;
  io.to('admins').emit('support:ticket_updated', ticket);
  if (ticket.user?._id) io.to(`user:${ticket.user._id}`).emit('support:ticket_updated', ticket);
  if (ticket.assignedTo?._id) {
    io.to(`user:${ticket.assignedTo._id}`).emit('support:ticket_updated', ticket);
  }
};

const listUsers = async (req, res) => {
  const users = await User.find().select('-password -twoFactorSecret').sort({ createdAt: -1 });
  res.json(users);
};

const updateUserControls = async (req, res) => {
  const { userId } = req.params;
  const {
    role,
    kycStatus,
    isEmailVerified,
    isSuspended,
    accountType,
    firstName,
    lastName,
    username,
    country,
    phone,
  } = req.body;

  const user = await User.findById(userId);
  if (!user) return res.status(404).json({ message: 'User not found.' });

  if (role && ['user', 'admin', 'trader'].includes(role)) {
    user.role = role;
  }
  if (kycStatus && ['pending', 'approved', 'rejected'].includes(kycStatus)) {
    user.kycStatus = kycStatus;
  }
  if (typeof isEmailVerified === 'boolean') {
    user.isEmailVerified = isEmailVerified;
  }
  if (typeof isSuspended === 'boolean') {
    user.isSuspended = isSuspended;
  }
  if (accountType && ['standard', 'pro', 'enterprise'].includes(accountType)) {
    user.accountType = accountType;
  }
  if (firstName !== undefined) user.firstName = String(firstName || '').trim();
  if (lastName !== undefined) user.lastName = String(lastName || '').trim();
  const recomputedName = `${user.firstName || ''} ${user.lastName || ''}`.trim();
  if (recomputedName) user.fullName = recomputedName;

  if (username !== undefined) {
    const normalizedUsername = String(username || '')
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

  if (country !== undefined || phone !== undefined) {
    user.profile = {
      ...user.profile,
      ...(country !== undefined ? { country: String(country || '').trim() } : {}),
      ...(phone !== undefined
        ? {
            phone: String(phone || '')
              .replace(/[^\d+]/g, '')
              .slice(0, 24),
          }
        : {}),
    };
  }

  await user.save();
  res.json(user);
};

const updateUserBalances = async (req, res) => {
  const { userId } = req.params;
  const { mode = 'set', balances = {} } = req.body;

  if (!['set', 'add'].includes(mode)) {
    return res.status(400).json({ message: 'Invalid mode. Use set or add.' });
  }

  const user = await User.findById(userId);
  if (!user) return res.status(404).json({ message: 'User not found.' });

  Object.entries(balances).forEach(([asset, amount]) => {
    const numericAmount = Number(amount);
    if (Number.isNaN(numericAmount)) return;

    const current = Number(user.balances?.[asset] || 0);
    const nextValue = mode === 'add' ? current + numericAmount : numericAmount;
    user.balances[asset] = Number(nextValue.toFixed(8));
  });

  await user.save();

  await Notification.create({
    user: user._id,
    type: 'admin',
    title: 'Account balance adjusted',
    body: `Your account balances were updated by support (${mode} mode).`,
  });

  res.json({ balances: user.balances, userId: user._id });
};

const updateKyc = async (req, res) => {
  const { userId } = req.params;
  const { kycStatus } = req.body;

  const user = await User.findByIdAndUpdate(userId, { kycStatus }, { new: true });
  if (!user) return res.status(404).json({ message: 'User not found.' });

  await Notification.create({
    user: user._id,
    type: 'admin',
    title: 'KYC status updated',
    body: `Your KYC is now ${kycStatus}`,
  });

  res.json(user);
};

const broadcastAnnouncement = async (req, res) => {
  const { title, body } = req.body;
  const users = await User.find().select('_id');

  await Notification.insertMany(
    users.map((user) => ({
      user: user._id,
      title,
      body,
      type: 'admin',
    }))
  );

  res.json({ message: 'Announcement broadcasted.' });
};

const sendDirectMessage = async (req, res) => {
  const { userId, title, body } = req.body;
  if (!userId || !title || !body) {
    return res.status(400).json({ message: 'userId, title and body are required.' });
  }

  const user = await User.findById(userId);
  if (!user) return res.status(404).json({ message: 'User not found.' });

  await Notification.create({
    user: user._id,
    title,
    body,
    type: 'admin',
  });

  res.json({ message: 'Personal message sent.', userId: user._id });
};

const createCompetition = async (req, res) => {
  const competition = await Competition.create(req.body);
  res.status(201).json(competition);
};

const listCompetitions = async (req, res) => {
  const competitions = await Competition.find().sort({ createdAt: -1 });
  res.json(competitions);
};

const getTradingPlatformConfig = async (req, res) => {
  const config = await getOrCreatePlatformConfig();
  res.json(config);
};

const updateTradingPlatformConfig = async (req, res) => {
  const config = await getOrCreatePlatformConfig();

  const next = {
    marketSymbols: sanitizeSymbols(
      req.body.marketSymbols?.length ? req.body.marketSymbols : config.marketSymbols
    ),
    cryptoWatchlist: sanitizeSymbols(
      req.body.cryptoWatchlist?.length ? req.body.cryptoWatchlist : config.cryptoWatchlist
    ),
    stockWatchlist: sanitizeSymbols(
      req.body.stockWatchlist?.length ? req.body.stockWatchlist : config.stockWatchlist
    ),
    spotlightCrypto: sanitizeSymbols(
      req.body.spotlightCrypto?.length ? req.body.spotlightCrypto : config.spotlightCrypto
    ),
    spotlightStocks: sanitizeSymbols(
      req.body.spotlightStocks?.length ? req.body.spotlightStocks : config.spotlightStocks
    ),
  };

  config.marketSymbols = next.marketSymbols;
  config.cryptoWatchlist = next.cryptoWatchlist;
  config.stockWatchlist = next.stockWatchlist;
  config.spotlightCrypto = next.spotlightCrypto;
  config.spotlightStocks = next.spotlightStocks;
  await config.save();

  res.json(config);
};

const getBotTradingConfig = async (req, res) => {
  const config = await getOrCreateBotTradingConfig();
  res.json(config);
};

const updateBotTradingConfig = async (req, res) => {
  const config = await getOrCreateBotTradingConfig();

  if (typeof req.body.enabled === 'boolean') config.enabled = req.body.enabled;
  if (typeof req.body.autoExecutionEnabled === 'boolean') {
    config.autoExecutionEnabled = req.body.autoExecutionEnabled;
  }

  if (req.body.minConfidence !== undefined) {
    config.minConfidence = clamp(Number(req.body.minConfidence), 40, 100);
  }
  if (req.body.maxRiskPerTrade !== undefined) {
    config.maxRiskPerTrade = clamp(Number(req.body.maxRiskPerTrade), 0.2, 10);
  }
  if (req.body.dailyTradeCap !== undefined) {
    config.dailyTradeCap = clamp(Number(req.body.dailyTradeCap), 1, 200);
  }
  if (req.body.cooldownMinutes !== undefined) {
    config.cooldownMinutes = clamp(Number(req.body.cooldownMinutes), 0, 240);
  }
  if (req.body.slippageBps !== undefined) {
    config.slippageBps = clamp(Number(req.body.slippageBps), 0, 200);
  }

  if (req.body.preferredSymbols) {
    config.preferredSymbols = sanitizeStringList(req.body.preferredSymbols, { upper: true });
  }
  if (req.body.allowedStrategies) {
    config.allowedStrategies = sanitizeStringList(req.body.allowedStrategies, { upper: false });
  }
  if (req.body.statusMessage !== undefined) {
    config.statusMessage = String(req.body.statusMessage || '')
      .trim()
      .slice(0, 280);
  }

  await config.save();
  res.json(config);
};

const getDashboardControlConfig = async (req, res) => {
  const config = await getOrCreateDashboardControlConfig();
  res.json(config);
};

const updateDashboardControlConfig = async (req, res) => {
  const config = await getOrCreateDashboardControlConfig();

  if (typeof req.body.signupEnabled === 'boolean') config.signupEnabled = req.body.signupEnabled;
  if (
    req.body.defaultAccountType &&
    ['standard', 'pro', 'enterprise'].includes(req.body.defaultAccountType)
  ) {
    config.defaultAccountType = req.body.defaultAccountType;
  }

  const stringFields = [
    'welcomeTitle',
    'welcomeBody',
    'clientIdTitle',
    'clientIdBodyTemplate',
    'referralTitle',
    'referralBodyTemplate',
    'sidebarHelpTitle',
    'sidebarHelpBody',
    'sidebarHelpActionLabel',
  ];
  stringFields.forEach((field) => {
    if (req.body[field] !== undefined) {
      config[field] = String(req.body[field] || '')
        .trim()
        .slice(0, 280);
    }
  });

  const defaults = req.body.defaultBalancesByAccountType;
  if (defaults && typeof defaults === 'object') {
    ['standard', 'pro', 'enterprise'].forEach((tier) => {
      if (!defaults[tier]) return;
      config.defaultBalancesByAccountType[tier] = {
        USD: Number(defaults[tier].USD ?? config.defaultBalancesByAccountType[tier].USD),
        BTC: Number(defaults[tier].BTC ?? config.defaultBalancesByAccountType[tier].BTC),
        ETH: Number(defaults[tier].ETH ?? config.defaultBalancesByAccountType[tier].ETH),
        EUR: Number(defaults[tier].EUR ?? config.defaultBalancesByAccountType[tier].EUR),
      };
    });
  }

  await config.save();
  res.json(config);
};

const listTraderProfiles = async (req, res) => {
  const profiles = await TraderProfile.find()
    .populate('user', 'fullName email role profile')
    .sort({ followers: -1, updatedAt: -1 });
  res.json(profiles);
};

const assignTraderProfile = async (req, res) => {
  const { userId } = req.params;
  const user = await User.findById(userId);
  if (!user) return res.status(404).json({ message: 'User not found.' });

  user.role = 'trader';
  await user.save();

  const profile = await upsertTraderProfile(
    user,
    req.body || {},
    Number(String(user._id).slice(-3))
  );
  const populated = await TraderProfile.findById(profile._id).populate(
    'user',
    'fullName email role profile'
  );
  res.json(populated);
};

const bootstrapTraderProfiles = async (req, res) => {
  const desired = clamp(Number(req.body.count || 30), 12, 80);

  const users = await User.find({ isSuspended: { $ne: true } })
    .sort({ createdAt: 1 })
    .limit(desired + 10);
  const selected = users.filter((item) => item.role !== 'admin').slice(0, desired);

  await Promise.all(
    selected.map(async (candidate, index) => {
      candidate.role = 'trader';
      await candidate.save();
      return upsertTraderProfile(candidate, {}, index + 1);
    })
  );

  const profiles = await TraderProfile.find()
    .populate('user', 'fullName email role profile')
    .sort({ followers: -1 })
    .limit(120);

  res.json({ created: profiles.length, profiles });
};

const listSupportTickets = async (req, res) => {
  const tickets = await SupportTicket.find()
    .populate('user', 'fullName email')
    .populate('assignedTo', 'fullName email')
    .sort({ status: 1, priority: -1, lastMessageAt: -1, createdAt: -1 });

  res.json(tickets);
};

const assignSupportTicket = async (req, res) => {
  const { ticketId } = req.params;
  const { assigneeId } = req.body;

  const ticket = await SupportTicket.findById(ticketId);
  if (!ticket) return res.status(404).json({ message: 'Ticket not found.' });

  ticket.assignedTo = assigneeId || req.user._id;
  ticket.status = 'assigned';
  ticket.lastMessageAt = new Date();
  await ticket.save();

  const hydratedTicket = await SupportTicket.findById(ticketId)
    .populate('user', 'fullName email')
    .populate('assignedTo', 'fullName email');

  if (ticket.user) {
    await Notification.create({
      user: ticket.user,
      type: 'admin',
      title: 'Support ticket assigned',
      body: `A SwiftTrade specialist has been assigned to your ticket ${ticket._id}.`,
    });
  }

  emitSupportTicket(hydratedTicket);
  res.json(hydratedTicket);
};

const updateSupportTicketStatus = async (req, res) => {
  const { ticketId } = req.params;
  const { status, priority, closeNote } = req.body;

  const ticket = await SupportTicket.findById(ticketId);
  if (!ticket) return res.status(404).json({ message: 'Ticket not found.' });

  if (status) ticket.status = status;
  if (priority) ticket.priority = priority;
  if (closeNote) ticket.transcript = `${ticket.transcript}\n\nADMIN NOTE: ${closeNote}`;
  ticket.lastMessageAt = new Date();
  await ticket.save();

  const hydratedTicket = await SupportTicket.findById(ticketId)
    .populate('user', 'fullName email')
    .populate('assignedTo', 'fullName email');

  if (ticket.user) {
    await Notification.create({
      user: ticket.user,
      type: 'admin',
      title: `Support ticket ${ticket.status}`,
      body: `Ticket ${ticket._id} has been updated to ${ticket.status}.`,
    });
  }

  emitSupportTicket(hydratedTicket);
  res.json(hydratedTicket);
};

module.exports = {
  getOverview,
  listUsers,
  updateUserControls,
  updateUserBalances,
  updateKyc,
  broadcastAnnouncement,
  sendDirectMessage,
  createCompetition,
  listCompetitions,
  getTradingPlatformConfig,
  updateTradingPlatformConfig,
  getBotTradingConfig,
  updateBotTradingConfig,
  getDashboardControlConfig,
  updateDashboardControlConfig,
  listTraderProfiles,
  assignTraderProfile,
  bootstrapTraderProfiles,
  listSupportTickets,
  assignSupportTicket,
  updateSupportTicketStatus,
};
