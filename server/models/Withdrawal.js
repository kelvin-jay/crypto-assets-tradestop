import mongoose from 'mongoose';

const WithdrawalSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    fundsAccount: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'FundsAccount',
      required: true,
      index: true,
    },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, required: true, uppercase: true, trim: true, index: true },
    network: { type: String, required: true, trim: true },
    destination: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: [
        'pending',
        'authorization_required',
        'processing',
        'approved',
        'declined',
        'cancelled',
      ],
      default: 'pending',
      index: true,
    },
    authorizationRequired: { type: Boolean, default: false },
    authorizationStatus: {
      type: String,
      enum: ['none', 'pending', 'verified', 'locked', 'expired', 'cancelled'],
      default: 'none',
    },
    requestedAt: { type: Date, default: Date.now },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
    reviewNote: { type: String, default: '' },
    externalTransactionReference: { type: String, default: '' },
  },
  { timestamps: true }
);

WithdrawalSchema.index({ user: 1, createdAt: -1 });

export default mongoose.models.Withdrawal || mongoose.model('Withdrawal', WithdrawalSchema);
