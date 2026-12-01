import mongoose from 'mongoose';

const FundsAccountSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    currency: { type: String, required: true, uppercase: true, trim: true },
    availableBalance: { type: Number, default: 0, min: 0 },
    reservedBalance: { type: Number, default: 0, min: 0 },
    status: { type: String, enum: ['active', 'suspended'], default: 'active' },
  },
  { timestamps: true }
);

FundsAccountSchema.index({ user: 1, currency: 1 }, { unique: true });

export default mongoose.models.FundsAccount || mongoose.model('FundsAccount', FundsAccountSchema);
