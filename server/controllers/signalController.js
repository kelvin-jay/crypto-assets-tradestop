const Signal = require('../models/Signal');
const Notification = require('../models/Notification');
const User = require('../models/User');
const BotTradingConfig = require('../models/BotTradingConfig');
const { getIO } = require('../config/socket');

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

const getOrCreateBotTradingConfig = async () => {
  let config = await BotTradingConfig.findOne().sort({ createdAt: -1 });
  if (!config) {
    config = await BotTradingConfig.create(DEFAULT_BOT_CONFIG);
  }
  return config;
};

const createSignal = async (req, res) => {
  const signal = await Signal.create({
    ...req.body,
    createdBy: req.user._id,
  });

  const users = await User.find({ role: 'user' }).select('_id');
  await Notification.insertMany(
    users.map((u) => ({
      user: u._id,
      type: 'signal',
      title: `New ${signal.action.toUpperCase()} signal ${signal.symbol}`,
      body: `Entry ${signal.entryPrice}, SL ${signal.stopLoss}, TP ${signal.takeProfit}`,
    }))
  );

  const io = getIO();
  if (io) io.emit('signal:new', signal);

  res.status(201).json(signal);
};

const getSignals = async (req, res) => {
  const signals = await Signal.find().sort({ createdAt: -1 }).limit(100);
  res.json(signals);
};

const getBotCenter = async (req, res) => {
  const [signals, config, user] = await Promise.all([
    Signal.find().sort({ createdAt: -1 }).limit(120),
    getOrCreateBotTradingConfig(),
    User.findById(req.user._id).select('botSettings balances profile.role'),
  ]);

  const activeSignals = signals.filter((item) => item.status === 'active');
  const avgConfidence =
    signals.length > 0
      ? signals.reduce((sum, item) => sum + Number(item.confidence || 0), 0) / signals.length
      : 0;

  const avgRiskReward =
    signals.length > 0
      ? signals.reduce((sum, item) => {
          const risk = Math.abs(Number(item.entryPrice || 0) - Number(item.stopLoss || 0)) || 1;
          const reward = Math.abs(Number(item.takeProfit || 0) - Number(item.entryPrice || 0));
          return sum + reward / risk;
        }, 0) / signals.length
      : 0;

  const assetMix = signals.reduce(
    (acc, item) => {
      const symbol = String(item.symbol || '').toUpperCase();
      if (!symbol) return acc;
      if (symbol.includes('USD')) acc.forexCrypto += 1;
      else acc.other += 1;
      return acc;
    },
    { forexCrypto: 0, other: 0 }
  );

  res.json({
    signals,
    stats: {
      totalSignals: signals.length,
      activeSignals: activeSignals.length,
      avgConfidence: Number(avgConfidence.toFixed(2)),
      avgRiskReward: Number(avgRiskReward.toFixed(2)),
      highConfidenceCount: signals.filter((item) => Number(item.confidence || 0) >= 85).length,
      assetMix,
    },
    botConfig: config,
    myBotSettings: user?.botSettings || {
      enabled: false,
      strategy: 'momentum',
      maxDailyTrades: 5,
    },
  });
};

module.exports = { createSignal, getSignals, getBotCenter };
