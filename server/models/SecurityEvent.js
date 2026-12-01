import mongoose from 'mongoose';

const SecurityEventSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    email: { type: String, default: '', lowercase: true, trim: true, index: true },
    event: { type: String, required: true, index: true },
    success: { type: Boolean, default: false, index: true },
    ipAddress: { type: String, default: '' },
    userAgent: { type: String, default: '' },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

SecurityEventSchema.index({ createdAt: -1 });

export default mongoose.models.SecurityEvent ||
  mongoose.model('SecurityEvent', SecurityEventSchema);
