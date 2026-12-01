import mongoose from 'mongoose';

const AnnouncementSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 160 },
    message: { type: String, required: true, trim: true, maxlength: 4000 },
    type: {
      type: String,
      enum: ['global', 'trading', 'maintenance', 'account', 'withdrawal'],
      default: 'global',
      index: true,
    },
    priority: {
      type: String,
      enum: ['low', 'normal', 'high', 'urgent'],
      default: 'normal',
      index: true,
    },
    targetAudience: { type: String, enum: ['all', 'users', 'admins'], default: 'all', index: true },
    startsAt: { type: Date, default: Date.now, index: true },
    expiresAt: { type: Date, default: null, index: true },
    active: { type: Boolean, default: true, index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

AnnouncementSchema.index({ active: 1, startsAt: 1, expiresAt: 1 });

export default mongoose.models.Announcement || mongoose.model('Announcement', AnnouncementSchema);
