import mongoose from 'mongoose';

const TradeOrderSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    account: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'TradingAccount',
      required: true,
      index: true,
    },
    symbol: { type: String, required: true, uppercase: true, index: true },
    side: { type: String, enum: ['buy', 'sell'], required: true },
    leverage: { type: Number, default: 1, min: 1, max: 100 },
    type: { type: String, enum: ['market', 'limit'], default: 'market' },
    timeInForce: { type: String, enum: ['GTC', 'IOC', 'FOK'], default: 'GTC' },
    quantity: { type: Number, required: true, min: 0 },
    requestedPrice: { type: Number, default: null },
    filledPrice: { type: Number, default: null },
    filledQuantity: { type: Number, default: 0 },
    notional: { type: Number, default: 0 },
    fee: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ['pending', 'filled', 'cancelled', 'rejected'],
      default: 'pending',
      index: true,
    },
    executionKind: { type: String, enum: ['open', 'close'], default: 'open', index: true },
    rejectionReason: { type: String, default: '' },
    clientOrderId: { type: String, default: '' },
    idempotencyKey: { type: String, default: undefined },
    source: { type: String, enum: ['manual', 'copy'], default: 'manual', index: true },
    copiedFromTrader: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    copyRelation: { type: mongoose.Schema.Types.ObjectId, ref: 'CopyTrading', default: null },
    position: { type: mongoose.Schema.Types.ObjectId, ref: 'Position', default: null },
    executedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

TradeOrderSchema.index({ user: 1, createdAt: -1 });
TradeOrderSchema.index(
  { user: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } }
);

export default mongoose.models.TradeOrder || mongoose.model('TradeOrder', TradeOrderSchema);
