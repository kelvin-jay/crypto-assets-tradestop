const Trade = require('../models/Trade');
const User = require('../models/User');
const Notification = require('../models/Notification');
const CopyTrading = require('../models/CopyTrading');
const { getCurrentPrices } = require('../services/marketService');
const { getIO } = require('../config/socket');

const feeRate = 0.001;

const executeTrade = async (userId, payload, source = 'manual', copiedFromTrader = null) => {
  const user = await User.findById(userId);
  const prices = getCurrentPrices();
  const marketPrice = prices[payload.symbol] || payload.entryPrice;
  const executedPrice = payload.type === 'market' ? marketPrice : payload.entryPrice;

  const notional = executedPrice * payload.quantity;
  const fee = notional * feeRate;

  if ((user.balances.USD || 0) < notional + fee) {
    throw new Error('Insufficient USD balance for this trade.');
  }

  user.balances.USD -= notional + fee;
  await user.save();

  const simulatedExit = executedPrice * (1 + (Math.random() - 0.45) * 0.03);
  const pnl = payload.side === 'buy' ? (simulatedExit - executedPrice) * payload.quantity : (executedPrice - simulatedExit) * payload.quantity;
  user.balances.USD += notional + pnl;
  await user.save();

  const trade = await Trade.create({
    user: userId,
    symbol: payload.symbol,
    side: payload.side,
    type: payload.type,
    quantity: payload.quantity,
    entryPrice: executedPrice,
    stopLoss: payload.stopLoss,
    takeProfit: payload.takeProfit,
    pnl: Number(pnl.toFixed(2)),
    source,
    copiedFromTrader,
  });

  await Notification.create({
    user: userId,
    type: 'trade',
    title: `Trade executed: ${payload.symbol}`,
    body: `${payload.side.toUpperCase()} ${payload.quantity} ${payload.symbol} with PnL ${trade.pnl.toFixed(2)} USD`,
  });

  const io = getIO();
  if (io) {
    io.to(`user:${userId}`).emit('trade:executed', trade);
    io.to(`user:${userId}`).emit('balance:update', user.balances);
  }

  return trade;
};

const placeOrder = async (req, res) => {
  const trade = await executeTrade(req.user._id, req.body, 'manual');

  const followers = await CopyTrading.find({ trader: req.user._id, status: 'active' });
  await Promise.all(
    followers.map((relation) =>
      executeTrade(
        relation.follower,
        {
          ...req.body,
          quantity: Math.max(0.001, relation.amountPerTrade / req.body.entryPrice),
        },
        'copy',
        req.user._id
      ).catch(() => null)
    )
  );

  res.status(201).json(trade);
};

const getMyTrades = async (req, res) => {
  const trades = await Trade.find({ user: req.user._id }).sort({ createdAt: -1 });
  res.json(trades);
};

const getLeaderboard = async (req, res) => {
  const leaderboard = await Trade.aggregate([
    {
      $group: {
        _id: '$user',
        totalPnl: { $sum: '$pnl' },
        wins: { $sum: { $cond: [{ $gt: ['$pnl', 0] }, 1, 0] } },
        total: { $sum: 1 },
      },
    },
    {
      $project: {
        totalPnl: 1,
        winRate: {
          $cond: [{ $eq: ['$total', 0] }, 0, { $multiply: [{ $divide: ['$wins', '$total'] }, 100] }],
        },
      },
    },
    { $sort: { totalPnl: -1 } },
    { $limit: 20 },
  ]);

  res.json(leaderboard);
};

module.exports = { placeOrder, getMyTrades, getLeaderboard, executeTrade };
