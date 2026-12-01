import mongoose from 'mongoose';

const { Schema } = mongoose;

const CopyTradingSchema = new Schema(
  {
    follower: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    trader: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    amountPerTrade: {
      type: Number,
      required: true,
      min: 50,
      max: 100000,
    },
    status: {
      type: String,
      enum: ['pending', 'approved', 'active', 'paused', 'stopped', 'rejected'],
      default: 'pending',
      required: true,
    },
    copiedTrades: {
      type: Number,
      default: 0,
      min: 0,
    },
    failedCopies: {
      type: Number,
      default: 0,
      min: 0,
    },
    lastCopiedAt: {
      type: Date,
      default: null,
    },
    lastCopyError: {
      type: String,
      default: '',
      maxlength: 500,
    },
    requestNote: {
      type: String,
      default: '',
      maxlength: 1000,
    },
    adminNote: {
      type: String,
      default: '',
      maxlength: 1000,
    },
    reviewedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    requestedAt: {
      type: Date,
      default: Date.now,
    },
    approvedAt: {
      type: Date,
      default: null,
    },
    rejectedAt: {
      type: Date,
      default: null,
    },
    stoppedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

CopyTradingSchema.index({ follower: 1, trader: 1 }, { unique: true });

export default mongoose.models.CopyTrading ||
  mongoose.model('CopyTrading', CopyTradingSchema);
