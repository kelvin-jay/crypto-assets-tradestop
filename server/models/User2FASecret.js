import mongoose from 'mongoose';

const User2FASecretSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    secretEncrypted: { type: String, required: true, select: false },
  },
  { timestamps: true }
);

export default mongoose.models.User2FASecret ||
  mongoose.model('User2FASecret', User2FASecretSchema);
