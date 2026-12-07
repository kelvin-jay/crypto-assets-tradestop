import mongoose from 'mongoose';
import TradingAccount from '../models/TradingAccount.js';
import MarketAsset from '../models/MarketAsset.js';
import TradeOrder from '../models/TradeOrder.js';
import Position from '../models/Position.js';
import TradeExecution from '../models/TradeExecution.js';
import TransactionLedger from '../models/TransactionLedger.js';
import User from '../models/User.js';
import { getTradingSettings } from './TradingSettingsService.js';

export const ensureTradingAccount = async (userId, session) => {
  const account = await TradingAccount.findOneAndUpdate(
    { user: userId },
    { $setOnInsert: { user: userId, accountType: 'live', balance: 0 } },
    {
      upsert: true,
      returnDocument: 'after',
      setDefaultsOnInsert: true,
      ...(session ? { session } : {}),
    }
  );

  const hasDefaultDemoBalance =
    account.accountType === 'demo' &&
    Number(account.balance) === 10000 &&
    Number(account.reservedMargin || 0) === 0 &&
    Number(account.realizedPnl || 0) === 0;
  if (!hasDefaultDemoBalance) return account;

  const activityQueries = [
    TradeOrder.exists({ account: account._id, status: 'filled' }),
    Position.exists({ account: account._id }),
    TransactionLedger.exists({ account: account._id }),
  ];
  const activity = await Promise.all(
    activityQueries.map((query) => (session ? query.session(session) : query))
  );
  if (activity.some(Boolean)) return account;

  account.accountType = 'live';
  account.balance = 0;
  await account.save(session ? { session } : undefined);
  return account;
};

export const calculatePositionPnl = (position, market) => {
  if (!position || position.status !== 'open' || !market) return 0;
  const delta =
    position.side === 'long'
      ? market.price - position.averageEntryPrice
      : position.averageEntryPrice - market.price;
  return delta * position.quantity;
};

export const placeMarketOrder = async ({
  userId,
  symbol,
  side,
  quantity,
  leverage = 1,
  clientOrderId = '',
  source = 'manual',
  copiedFromTrader = null,
  copyRelation = null,
}) => {
  const normalizedSymbol = String(symbol || '')
    .trim()
    .toUpperCase();
  const normalizedSide = String(side || '')
    .trim()
    .toLowerCase();
  const qty = Number(quantity);
  const lev = Number(leverage);
  const idempotencyKey = String(clientOrderId || '').trim();

  if (!['buy', 'sell'].includes(normalizedSide)) throw new Error('side must be buy or sell.');
  if (!Number.isFinite(qty) || qty <= 0) throw new Error('quantity must be greater than zero.');
  if (!Number.isFinite(lev) || lev < 1) throw new Error('leverage must be at least 1.');
  if (idempotencyKey.length < 8 || idempotencyKey.length > 100) {
    throw new Error('A unique clientOrderId between 8 and 100 characters is required.');
  }

  const session = await mongoose.startSession();
  let result;
  try {
    await session.withTransaction(async () => {
      const priorOrder = await TradeOrder.findOne({ user: userId, idempotencyKey }).session(
        session
      );
      if (priorOrder) {
        const sameRequest =
          priorOrder.symbol === normalizedSymbol &&
          priorOrder.side === normalizedSide &&
          priorOrder.quantity === qty &&
          priorOrder.leverage === lev;
        if (!sameRequest) throw new Error('clientOrderId was already used for a different order.');
        const [position, account, market] = await Promise.all([
          Position.findById(priorOrder.position).session(session),
          TradingAccount.findById(priorOrder.account).session(session),
          MarketAsset.findOne({ symbol: normalizedSymbol }).session(session),
        ]);
        result = { order: priorOrder, position, account, market, replayed: true };
        return;
      }

      const market = await MarketAsset.findOne({ symbol: normalizedSymbol, enabled: true }).session(
        session
      );
      if (!market) throw new Error('Trading symbol is unavailable.');
      const settings = await getTradingSettings(session);
      if (settings.maintenanceMode || !settings.tradingEnabled)
        throw new Error('Trading is temporarily unavailable.');
      if (!settings.newPositionsEnabled)
        throw new Error('Opening new positions is temporarily disabled.');
      if (qty < market.minQuantity || qty > market.maxQuantity)
        throw new Error('Quantity is outside the allowed range.');
      const maxLeverage = Math.min(Number(market.maxLeverage), Number(settings.maxLeverage));
      if (lev > maxLeverage)
        throw new Error(`Maximum leverage for ${normalizedSymbol} is ${maxLeverage}x.`);

      const [account, user] = await Promise.all([
        ensureTradingAccount(userId, session),
        User.findById(userId).session(session),
      ]);
      if (account.status !== 'active') throw new Error('Trading account is suspended.');
      if (!user || (user.status && user.status !== 'active') || user.tradingDisabled) {
        throw new Error('Trading is disabled for this account.');
      }

      const executionPrice = normalizedSide === 'buy' ? market.ask : market.bid;
      const notional = executionPrice * qty;
      if (
        notional < Number(settings.minimumOrderUsd) ||
        notional > Number(settings.maximumOrderUsd)
      ) {
        throw new Error('Order notional is outside configured platform limits.');
      }
      const fee = notional * Number(settings.tradingFeeRate);
      const requiredMargin = notional / lev;
      if (account.balance < requiredMargin + fee)
        throw new Error('Insufficient trading account balance.');

      const [order] = await TradeOrder.create(
        [
          {
            user: userId,
            account: account._id,
            symbol: normalizedSymbol,
            side: normalizedSide,
            leverage: lev,
            type: 'market',
            quantity: qty,
            requestedPrice: market.price,
            filledPrice: executionPrice,
            filledQuantity: qty,
            notional,
            fee,
            status: 'filled',
            clientOrderId: idempotencyKey,
            idempotencyKey,
            source,
            copiedFromTrader,
            copyRelation,
            executedAt: new Date(),
          },
        ],
        { session }
      );

      const positionSide = normalizedSide === 'buy' ? 'long' : 'short';
      let position = await Position.findOne({
        user: userId,
        symbol: normalizedSymbol,
        side: positionSide,
        status: 'open',
        copyRelation: copyRelation || null,
      }).session(session);
      if (!position) {
        [position] = await Position.create(
          [
            {
              user: userId,
              account: account._id,
              symbol: normalizedSymbol,
              side: positionSide,
              source,
              copiedFromTrader,
              copyRelation,
              quantity: qty,
              averageEntryPrice: executionPrice,
              leverage: lev,
              reservedMargin: requiredMargin,
            },
          ],
          { session }
        );
      } else {
        const previousQuantity = position.quantity;
        const newQuantity = previousQuantity + qty;
        position.averageEntryPrice =
          (position.averageEntryPrice * previousQuantity + executionPrice * qty) / newQuantity;
        position.quantity = newQuantity;
        position.leverage = Math.max(position.leverage, lev);
        position.reservedMargin = Number(position.reservedMargin || 0) + requiredMargin;
        await position.save({ session });
      }

      const [execution] = await TradeExecution.create(
        [
          {
            order: order._id,
            position: position._id,
            user: userId,
            kind: 'open',
            symbol: normalizedSymbol,
            side: normalizedSide,
            quantity: qty,
            price: executionPrice,
            notional,
            fee,
          },
        ],
        { session }
      );

      let balance = account.balance;
      await TransactionLedger.create(
        [
          {
            user: userId,
            account: account._id,
            type: 'margin_reservation',
            amount: -requiredMargin,
            currency: account.currency,
            previousBalance: balance,
            resultingBalance: balance - requiredMargin,
            referenceType: 'trade_order',
            referenceId: String(order._id),
            idempotencyKey: `order:${order._id}:margin`,
            description: 'Trading margin reserved.',
            performedBy: userId,
          },
        ],
        { session }
      );
      balance -= requiredMargin;
      await TransactionLedger.create(
        [
          {
            user: userId,
            account: account._id,
            type: 'trading_fee',
            amount: -fee,
            currency: account.currency,
            previousBalance: balance,
            resultingBalance: balance - fee,
            referenceType: 'trade_order',
            referenceId: String(order._id),
            idempotencyKey: `order:${order._id}:fee`,
            description: 'Order execution fee.',
            performedBy: userId,
          },
        ],
        { session }
      );

      account.balance = balance - fee;
      account.reservedMargin += requiredMargin;
      await account.save({ session });
      order.position = position._id;
      await order.save({ session });
      result = { order, position, account, market, execution, replayed: false };
    });
    return result;
  } finally {
    await session.endSession();
  }
};
