import mongoose from 'mongoose';

const TransactionLedgerSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    account: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'TradingAccount',
      default: null,
      index: true,
    },
    fundsAccount: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'FundsAccount',
      default: null,
      index: true,
    },
    balanceType: { type: String, enum: ['available', 'reserved'], default: 'available' },
    type: {
      type: String,
      enum: [
        'margin_reservation',
        'margin_release',
        'trading_fee',
        'realized_pnl',
        'deposit',
        'withdrawal_reserved',
        'withdrawal',
        'refund',
        'admin_adjustment',
      ],
      required: true,
      index: true,
    },
    amount: { type: Number, required: true },
    currency: { type: String, default: 'USD', uppercase: true },
    previousBalance: { type: Number, required: true },
    resultingBalance: { type: Number, required: true },
    referenceType: { type: String, required: true },
    referenceId: { type: String, required: true },
    idempotencyKey: { type: String, required: true, unique: true },
    description: { type: String, default: '' },
    performedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

TransactionLedgerSchema.index({ user: 1, createdAt: -1 });

export default mongoose.models.TransactionLedger ||
  mongoose.model('TransactionLedger', TransactionLedgerSchema);
