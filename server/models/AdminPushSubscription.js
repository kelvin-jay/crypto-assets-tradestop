import mongoose from 'mongoose';

const AdminPushSubscriptionSchema = new mongoose.Schema(
  {
    admin: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    endpoint: { type: String, required: true, unique: true, maxlength: 4096 },
    keys: {
      p256dh: { type: String, required: true, maxlength: 512 },
      auth: { type: String, required: true, maxlength: 256 },
    },
    expirationTime: { type: Number, default: null },
    userAgent: { type: String, default: '', maxlength: 500 },
  },
  { timestamps: true }
);

AdminPushSubscriptionSchema.index({ admin: 1, updatedAt: -1 });

export default mongoose.models.AdminPushSubscription ||
  mongoose.model('AdminPushSubscription', AdminPushSubscriptionSchema);
