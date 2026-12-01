import mongoose from 'mongoose';

const KVNodeSchema = new mongoose.Schema(
  {
    path: { type: String, required: true, unique: true },
    value: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  { timestamps: true }
);

export default mongoose.models.KVNode || mongoose.model('KVNode', KVNodeSchema);
