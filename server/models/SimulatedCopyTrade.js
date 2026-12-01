import mongoose from 'mongoose';

const { Schema } = mongoose;

const SimulatedCopyTradeSchema = new Schema(
  {
    follower: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    trader: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    relationship: {
      type: Schema.Types.ObjectId,
      ref: 'CopyTrading',
      required: true,
      index: true,
    },
    symbol: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      maxlength: 30,
    },
    direction: {
      type: String,
      enum: ['buy', 'sell'],
      required: true,
    },
    entryPrice: {
      type: Number,
      required: true,
      min: 0,
    },
    closingPrice: {
      type: Number,
      default: null,
      min: 0,
    },
    quantity: {
      type: Number,
      required: true,
      min: 0,
    },
    simulatedAllocation: {
      type: Number,
      required: true,
      min: 50,
      max: 100000,
    },
    simulatedPnl: {
      type: Number,
      default: 0,
    },
    outcome: {
      type: String,
      enum: ['won', 'lost', 'pending'],
      default: 'pending',
      index: true,
    },
    status: {
      type: String,
      enum: ['open', 'completed'],
      default: 'open',
      required: true,
      index: true,
    },
    administrativeNote: {
      type: String,
      default: '',
      maxlength: 2000,
    },
    closingNote: {
      type: String,
      default: '',
      maxlength: 2000,
    },
    openedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    closedAt: {
      type: Date,
      default: null,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  { timestamps: true }
);

SimulatedCopyTradeSchema.index({ follower: 1, status: 1, openedAt: -1 });
SimulatedCopyTradeSchema.index({ trader: 1, status: 1, openedAt: -1 });

export default mongoose.models.SimulatedCopyTrade ||
  mongoose.model('SimulatedCopyTrade', SimulatedCopyTradeSchema);
