import mongoose from 'mongoose';

const SystemSettingSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, index: true },
    value: { type: mongoose.Schema.Types.Mixed, required: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    version: { type: Number, default: 1, min: 1 },
  },
  { timestamps: true }
);

export default mongoose.models.SystemSetting ||
  mongoose.model('SystemSetting', SystemSettingSchema);
