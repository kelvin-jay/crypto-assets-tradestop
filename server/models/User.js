import mongoose from 'mongoose';

const UserSchema = new mongoose.Schema(
  {
    name: { type: String, default: '' },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, default: '' },
    country: { type: String, default: '' },
    phone: { type: String, default: '' },
    role: { type: String, default: 'user' },
    status: {
      type: String,
      enum: ['active', 'suspended', 'locked'],
      default: 'active',
      index: true,
    },
    tradingDisabled: { type: Boolean, default: false },
    withdrawalsDisabled: { type: Boolean, default: false },
    kycStatus: {
      type: String,
      enum: ['not_submitted', 'pending', 'verified', 'rejected'],
      default: 'not_submitted',
      index: true,
    },
    kycUpdatedAt: { type: Date, default: null },
    accountPlan: {
      type: String,
      enum: ['starter', 'core', 'active', 'pro', 'elite'],
      default: 'starter',
      index: true,
    },
    accountPlanUpdatedAt: { type: Date, default: null },
    emailVerified: { type: Boolean, default: false },
    provider: { type: String, default: 'password' },
    lastLoginAt: { type: Date, default: null },
    adminNote: { type: String, default: '' },
    adminMetrics: {
      type: mongoose.Schema.Types.Mixed,
      default: () => ({}),
    },
  },
  { timestamps: true }
);

export default mongoose.models.User || mongoose.model('User', UserSchema);
