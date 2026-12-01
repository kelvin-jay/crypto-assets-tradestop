import mongoose from 'mongoose';

const TraderReviewSchema = new mongoose.Schema(
  {
    trader: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    reviewer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, required: true, trim: true, minlength: 12, maxlength: 500 },
  },
  { timestamps: true }
);

TraderReviewSchema.index({ trader: 1, reviewer: 1 }, { unique: true });

export default mongoose.models.TraderReview ||
  mongoose.model('TraderReview', TraderReviewSchema);
