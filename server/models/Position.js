import mongoose from 'mongoose';

const PositionSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    account: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'TradingAccount',
      required: true,
      index: true,
    },
    symbol: { type: String, required: true, uppercase: true, index: true },
    side: { type: String, enum: ['long', 'short'], required: true },
    source: { type: String, enum: ['manual', 'copy'], default: 'manual', index: true },
    copiedFromTrader: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    copyRelation: { type: mongoose.Schema.Types.ObjectId, ref: 'CopyTrading', default: null },
    quantity: { type: Number, default: 0, min: 0 },
    averageEntryPrice: { type: Number, default: 0, min: 0 },
    leverage: { type: Number, default: 1, min: 1, max: 100 },
    reservedMargin: { type: Number, default: 0, min: 0 },
    realizedPnl: { type: Number, default: 0 },
    unrealizedPnl: { type: Number, default: 0 },
    status: { type: String, enum: ['open', 'closed'], default: 'open', index: true },
    closePrice: { type: Number, default: null },
    closeFee: { type: Number, default: 0, min: 0 },
    closeExecution: { type: mongoose.Schema.Types.ObjectId, ref: 'TradeExecution', default: null },
    openedAt: { type: Date, default: Date.now },
    closedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

PositionSchema.index({ user: 1, symbol: 1, side: 1, status: 1 });

export default mongoose.models.Position || mongoose.model('Position', PositionSchema);
