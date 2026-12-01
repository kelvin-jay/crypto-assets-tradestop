import mongoose from 'mongoose';

const SupportMessageSchema = new mongoose.Schema(
  {
    sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    senderRole: { type: String, enum: ['user', 'admin', 'support'], required: true },
    text: { type: String, default: '', maxlength: 4000 },
    attachment: {
      filename: { type: String, default: '' },
      originalName: { type: String, default: '' },
      mimetype: { type: String, default: '' },
      size: { type: Number, default: 0 },
      storagePath: { type: String, default: '' },
    },
    readByAdmin: { type: Boolean, default: false },
    readByUser: { type: Boolean, default: false },
  },
  { timestamps: true }
);

const SupportConversationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
    status: { type: String, enum: ['open', 'pending', 'resolved'], default: 'open', index: true },
    priority: { type: String, enum: ['low', 'normal', 'high'], default: 'normal', index: true },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    escalated: { type: Boolean, default: false, index: true },
    mode: { type: String, enum: ['normal', 'deescalation', 'escalation', 'human'], default: 'normal', index: true },
    messages: { type: [SupportMessageSchema], default: [] },
    lastMessageAt: { type: Date, default: Date.now, index: true },
  },
  { timestamps: true }
);

SupportConversationSchema.index({ status: 1, priority: 1, lastMessageAt: -1 });

export default mongoose.models.SupportConversation ||
  mongoose.model('SupportConversation', SupportConversationSchema);
