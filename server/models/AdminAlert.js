import mongoose from 'mongoose';

const AdminAlertSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ['support', 'visit', 'trade', 'copy'],
      required: true,
      index: true,
    },
    title: { type: String, required: true, maxlength: 120 },
    message: { type: String, required: true, maxlength: 500 },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
    readBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  },
  { timestamps: true }
);

AdminAlertSchema.index({ createdAt: -1 });

export default mongoose.models.AdminAlert ||
  mongoose.model('AdminAlert', AdminAlertSchema);
