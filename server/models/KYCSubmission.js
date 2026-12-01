import mongoose from 'mongoose';

const KYCSubmissionSchema = new mongoose.Schema(
  {
    fullName: { type: String, default: '' },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, default: '' },
    dob: { type: String, default: '' },
    country: { type: String, default: '' },
    address: { type: String, default: '' },
    identityDocumentType: { type: String, default: '' },
    documentWorkflowVersion: { type: Number, default: 1 },
    ssnEncrypted: { type: String, default: '', select: false },
    driversLicenseFile: { type: String, default: null },
    sscFile: { type: String, default: null },
    kycStatus: { type: String, enum: ['pending', 'verified', 'rejected'], default: 'pending' },
    kycMessage: { type: String, default: '' },
    adminNote: { type: String, default: '' },
    date: { type: String, default: () => new Date().toISOString() },
  },
  { timestamps: true }
);

export default mongoose.models.KYCSubmission ||
  mongoose.model('KYCSubmission', KYCSubmissionSchema);
