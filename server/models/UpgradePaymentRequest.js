import mongoose from 'mongoose';

const UpgradePaymentRequestSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    userEmail: { type: String, required: true, lowercase: true, trim: true, index: true },
    planId: { type: String, required: true },
    planName: { type: String, required: true },
    amountUsd: { type: Number, required: true, min: 100 },
    requestedCurrency: { type: String, required: true, uppercase: true },
    paymentCurrency: { type: String, default: '' },
    paymentNetwork: { type: String, default: '' },
    walletAddress: { type: String, default: '' },
    status: {
      type: String,
      enum: [
        'awaiting_instructions',
        'awaiting_payment',
        'payment_reported',
        'confirmed',
        'rejected',
      ],
      default: 'awaiting_payment',
      index: true,
    },
    paymentReportedAt: { type: Date, default: null },
    adminMessage: { type: String, default: '' },
  },
  { timestamps: true }
);

UpgradePaymentRequestSchema.index({ user: 1, createdAt: -1 });
UpgradePaymentRequestSchema.index({ status: 1, createdAt: -1 });

export default mongoose.models.UpgradePaymentRequest ||
  mongoose.model('UpgradePaymentRequest', UpgradePaymentRequestSchema);
