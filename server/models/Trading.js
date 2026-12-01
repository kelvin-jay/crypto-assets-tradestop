const mongoose = require('mongoose');

const tradeSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    symbol: { type: String, required: true },
    side: { type: String, enum: ['buy', 'sell'], required: true },
    type: { type: String, enum: ['market', 'limit'], required: true },
    quantity: { type: Number, required: true },
    entryPrice: { type: Number, required: true },
    stopLoss: { type: Number },
    takeProfit: { type: Number },
    status: { type: String, enum: ['open', 'filled', 'cancelled', 'closed'], default: 'filled' },
    pnl: { type: Number, default: 0 },
    copiedFromTrader: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    source: { type: String, enum: ['manual', 'copy', 'bot'], default: 'manual' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Trade', tradeSchema);
