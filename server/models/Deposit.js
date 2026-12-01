import mongoose from 'mongoose';

const DepositSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, required: true, uppercase: true, trim: true, index: true },
    network: { type: String, required: true, trim: true },
    method: { type: String, enum: ['crypto', 'bank', 'card', 'manual'], default: 'crypto' },
    transactionReference: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected', 'cancelled'],
      default: 'pending',
      index: true,
    },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
    reviewNote: { type: String, default: '' },
  },
  { timestamps: true }
);

DepositSchema.index({ user: 1, createdAt: -1 });

export default mongoose.models.Deposit || mongoose.model('Deposit', DepositSchema);
