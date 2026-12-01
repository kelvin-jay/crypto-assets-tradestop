import mongoose from 'mongoose';

const TradeExecutionSchema = new mongoose.Schema(
  {
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'TradeOrder', required: true, index: true },
    position: { type: mongoose.Schema.Types.ObjectId, ref: 'Position', default: null, index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    kind: { type: String, enum: ['open', 'close'], default: 'open', index: true },
    symbol: { type: String, required: true, uppercase: true, index: true },
    side: { type: String, enum: ['buy', 'sell'], required: true },
    quantity: { type: Number, required: true, min: 0 },
    price: { type: Number, required: true, min: 0 },
    notional: { type: Number, required: true, min: 0 },
    fee: { type: Number, default: 0, min: 0 },
    executedAt: { type: Date, default: Date.now, index: true },
  },
  { timestamps: true }
);

export default mongoose.models.TradeExecution ||
  mongoose.model('TradeExecution', TradeExecutionSchema);
