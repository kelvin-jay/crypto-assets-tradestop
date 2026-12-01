import mongoose from 'mongoose';

const WithdrawalAuthorizationSchema = new mongoose.Schema(
  {
    withdrawal: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Withdrawal',
      required: true,
      unique: true,
      index: true,
    },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    codeHash: { type: String, required: true, select: false },
    status: {
      type: String,
      enum: ['pending', 'verified', 'locked', 'expired', 'cancelled'],
      default: 'pending',
      index: true,
    },
    createdAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true, index: true },
    attempts: { type: Number, default: 0, min: 0 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    verifiedAt: { type: Date, default: null },
  },
  { timestamps: false }
);

export default mongoose.models.WithdrawalAuthorization ||
  mongoose.model('WithdrawalAuthorization', WithdrawalAuthorizationSchema);
