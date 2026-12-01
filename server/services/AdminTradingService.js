import mongoose from 'mongoose';
import AdminAuditLog from '../models/AdminAuditLog.js';
import MarketAsset from '../models/MarketAsset.js';
import Position from '../models/Position.js';
import TradeExecution from '../models/TradeExecution.js';
import TradeOrder from '../models/TradeOrder.js';
import TradingAccount from '../models/TradingAccount.js';
import TransactionLedger from '../models/TransactionLedger.js';
import { getTradingSettings } from './TradingSettingsService.js';

const addLedgerEntry = async (session, entry) => {
  const [record] = await TransactionLedger.create([entry], { session });
  return record;
};

const closePosition = async (
  positionId,
  { userId, actorId = userId, isAdmin = false, req } = {}
) => {
  const session = await mongoose.startSession();
  let result;

  try {
    await session.withTransaction(async () => {
      const position = await Position.findById(positionId).session(session);
      if (!position) {
        const error = new Error('Position not found.');
        error.status = 404;
        throw error;
      }
      if (!isAdmin && String(position.user) !== String(userId)) {
        const error = new Error('Position not found.');
        error.status = 404;
        throw error;
      }
      if (position.status === 'closed') {
        result = { position, alreadyClosed: true };
        return;
      }
      const settings = await getTradingSettings(session);
      if (!settings.positionClosingEnabled)
        throw new Error('Position closing is temporarily disabled.');

      const [market, account] = await Promise.all([
        MarketAsset.findOne({ symbol: position.symbol }).session(session),
        TradingAccount.findById(position.account).session(session),
      ]);
      if (!market || !account) throw new Error('Position market or account is unavailable.');

      const closePrice = position.side === 'long' ? market.bid : market.ask;
      if (!Number.isFinite(closePrice) || closePrice <= 0)
        throw new Error('Current market price is invalid.');
      const pnl =
        (position.side === 'long'
          ? closePrice - position.averageEntryPrice
          : position.averageEntryPrice - closePrice) * position.quantity;
      const fee = closePrice * position.quantity * Number(settings.tradingFeeRate);
      const margin = Number(
        position.reservedMargin ||
          (position.averageEntryPrice * position.quantity) / position.leverage
      );
      const previousState = {
        status: position.status,
        quantity: position.quantity,
        averageEntryPrice: position.averageEntryPrice,
        reservedMargin: margin,
      };

      const [order] = await TradeOrder.create(
        [
          {
            user: position.user,
            account: account._id,
            symbol: position.symbol,
            side: position.side === 'long' ? 'sell' : 'buy',
            source: position.source || 'manual',
            copiedFromTrader: position.copiedFromTrader,
            copyRelation: position.copyRelation,
            executionKind: 'close',
            leverage: position.leverage,
            type: 'market',
            quantity: position.quantity,
            requestedPrice: market.price,
            filledPrice: closePrice,
            filledQuantity: position.quantity,
            notional: closePrice * position.quantity,
            fee,
            status: 'filled',
            clientOrderId: `ADMIN-CLOSE-${position._id}`,
            executedAt: new Date(),
            position: position._id,
          },
        ],
        { session }
      );
      const [execution] = await TradeExecution.create(
        [
          {
            order: order._id,
            position: position._id,
            user: position.user,
            kind: 'close',
            symbol: position.symbol,
            side: order.side,
            quantity: position.quantity,
            price: closePrice,
            notional: closePrice * position.quantity,
            fee,
          },
        ],
        { session }
      );

      let balance = account.balance;
      await addLedgerEntry(session, {
        user: position.user,
        account: account._id,
        type: 'margin_release',
        amount: margin,
        currency: account.currency,
        previousBalance: balance,
        resultingBalance: balance + margin,
        referenceType: 'position',
        referenceId: String(position._id),
        idempotencyKey: `position:${position._id}:margin-release`,
        description: 'Margin released after position close.',
        performedBy: actorId,
      });
      balance += margin;

      await addLedgerEntry(session, {
        user: position.user,
        account: account._id,
        type: 'realized_pnl',
        amount: pnl,
        currency: account.currency,
        previousBalance: balance,
        resultingBalance: balance + pnl,
        referenceType: 'position',
        referenceId: String(position._id),
        idempotencyKey: `position:${position._id}:realized-pnl`,
        description: 'Realized P/L from position close.',
        performedBy: actorId,
      });
      balance += pnl;

      await addLedgerEntry(session, {
        user: position.user,
        account: account._id,
        type: 'trading_fee',
        amount: -fee,
        currency: account.currency,
        previousBalance: balance,
        resultingBalance: balance - fee,
        referenceType: 'position',
        referenceId: String(position._id),
        idempotencyKey: `position:${position._id}:close-fee`,
        description: 'Demo position close fee.',
        performedBy: actorId,
      });

      account.balance = balance - fee;
      account.reservedMargin = Math.max(0, account.reservedMargin - margin);
      account.realizedPnl += pnl;
      await account.save({ session });

      position.status = 'closed';
      position.closedAt = new Date();
      position.closePrice = closePrice;
      position.closeFee = fee;
      position.realizedPnl = pnl;
      position.reservedMargin = 0;
      position.closeExecution = execution._id;
      await position.save({ session });

      if (isAdmin) {
        await AdminAuditLog.create(
        [
          {
            admin: actorId,
            actor: actorId,
            actorType: 'admin',
            action: 'position.closed',
            resourceType: 'position',
            resourceId: String(position._id),
            previousState,
            newState: {
              status: 'closed',
              closePrice,
              realizedPnl: pnl,
              closeFee: fee,
              marginReleased: margin,
            },
            ipAddress: req?.ip || '',
            userAgent: String(req?.get?.('user-agent') || '').slice(0, 500),
          },
        ],
        { session }
        );
      }

      result = { position, account, order, execution, alreadyClosed: false };
    });
    return result;
  } finally {
    await session.endSession();
  }
};

export const closePositionAsAdmin = (positionId, req) =>
  closePosition(positionId, {
    userId: req.user._id,
    actorId: req.user._id,
    isAdmin: true,
    req,
  });

export const closePositionForUser = (positionId, userId, actorId = userId) =>
  closePosition(positionId, { userId, actorId });
