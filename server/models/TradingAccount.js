import mongoose from 'mongoose';

const TradingAccountSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
    accountType: { type: String, enum: ['live', 'demo', 'paper'], default: 'live' },
    currency: { type: String, default: 'USD', uppercase: true },
    balance: { type: Number, default: 0, min: 0 },
    reservedMargin: { type: Number, default: 0, min: 0 },
    realizedPnl: { type: Number, default: 0 },
    status: { type: String, enum: ['active', 'suspended'], default: 'active' },
  },
  { timestamps: true }
);

export default mongoose.models.TradingAccount || mongoose.model('TradingAccount', TradingAccountSchema);
