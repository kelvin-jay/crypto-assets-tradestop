import express from 'express';
import multer from 'multer';
import speakeasy from 'speakeasy';
import QRCode from 'qrcode';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import crypto from 'node:crypto';
import KYCSubmission from '../models/KYCSubmission.js';
import User from '../models/User.js';
import User2FASecret from '../models/User2FASecret.js';
import { requireAuth } from '../db/middleware/auth.js';
import { decryptSensitiveValue, encryptSensitiveValue } from '../services/SensitiveFieldService.js';
import { resolveUploadPath, uploadsRoot } from '../services/UploadStorage.js';

const router = express.Router();

router.use(cors());
router.use(express.json());

// File upload setup
const kycExtensionsByMimeType = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
};

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, uploadsRoot),
    filename: (_req, file, cb) => {
      cb(null, `kyc-${crypto.randomUUID()}${kycExtensionsByMimeType[file.mimetype] || ''}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 2 },
  fileFilter: (_req, file, cb) => {
    if (Object.hasOwn(kycExtensionsByMimeType, file.mimetype)) return cb(null, true);
    cb(new Error('Only JPG, PNG, WEBP, and PDF files are allowed.'));
  },
});

// 1. 2FA Setup: Generate secret and QR code
router.get('/2fa/setup', requireAuth, async (req, res) => {
  try {
    const email = req.user.email;
    const existing = await User2FASecret.findOne({ email }).select('+secretEncrypted').lean();
    if (existing?.secretEncrypted) return res.json({ enabled: true });

    const secret = speakeasy.generateSecret({ name: 'CryptoApp' });
    await User2FASecret.findOneAndUpdate(
      { email },
      { secretEncrypted: encryptSensitiveValue(secret.base32) },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
    );

    const qr = await QRCode.toDataURL(secret.otpauth_url);
    res.json({ secret: secret.base32, qr });
  } catch (error) {
    res.status(500).json({ error: error.message || 'Failed to setup 2FA' });
  }
});

// 2. 2FA Verify
router.post('/2fa/verify', requireAuth, async (req, res) => {
  try {
    const { token } = req.body;
    const email = req.user.email;

    const secretDoc = await User2FASecret.findOne({ email }).select('+secretEncrypted').lean();
    if (!secretDoc?.secretEncrypted) {
      return res.status(400).json({ error: 'No 2FA secret for this user' });
    }

    const verified = speakeasy.totp.verify({
      secret: decryptSensitiveValue(secretDoc.secretEncrypted),
      encoding: 'base32',
      token,
      window: 1,
    });

    res.json({ verified });
  } catch (error) {
    res.status(500).json({ error: error.message || 'Failed to verify 2FA token' });
  }
});

// 3. KYC Submission (fields + file upload)
router.post(
  '/kyc/submit',
  requireAuth,
  upload.fields([
    { name: 'driversLicense', maxCount: 1 },
    { name: 'ssc', maxCount: 1 },
    { name: 'identityDocument', maxCount: 1 },
    { name: 'proofOfAddress', maxCount: 1 },
  ]),
  async (req, res) => {
    try {
      const { fullName, phone, dob, country, address, identityDocumentType } = req.body;
      const email = req.user.email;

      const existing = await KYCSubmission.findOne({ email });
      const identityDocument =
        req.files?.identityDocument?.[0] || req.files?.driversLicense?.[0] || null;
      const proofOfAddress =
        req.files?.proofOfAddress?.[0] || req.files?.ssc?.[0] || null;
      const legalName = String(fullName || '').trim();
      const phoneNumber = String(phone || '').trim();
      const residenceCountry = String(country || '').trim();
      const residentialAddress = String(address || '').trim();
      const removeUploadedFiles = () => {
        Object.values(req.files || {})
          .flat()
          .forEach((file) => {
            try {
              fs.unlinkSync(file.path);
            } catch (error) {
              console.error(`Failed to remove invalid KYC upload: ${file.path}`, error);
            }
          });
      };

      if (
        legalName.length < 2 ||
        legalName.length > 120 ||
        !/^\+?[\d\s().-]{7,20}$/.test(phoneNumber) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(String(dob || '')) ||
        residenceCountry.length < 2 ||
        residenceCountry.length > 100 ||
        residentialAddress.length < 8 ||
        residentialAddress.length > 300
      ) {
        removeUploadedFiles();
        return res.status(400).json({ error: 'Complete all required identity and residence fields.' });
      }

      const dateOfBirth = new Date(`${String(dob).trim()}T00:00:00.000Z`);
      const adultCutoff = new Date();
      adultCutoff.setUTCFullYear(adultCutoff.getUTCFullYear() - 18);
      if (Number.isNaN(dateOfBirth.getTime()) || dateOfBirth > adultCutoff) {
        removeUploadedFiles();
        return res.status(400).json({ error: 'Applicants must be at least 18 years old.' });
      }

      if (!['passport', 'national_id', 'drivers_license'].includes(identityDocumentType)) {
        removeUploadedFiles();
        return res.status(400).json({ error: 'Select a supported identity document type.' });
      }

      const identityDocumentFile = identityDocument?.path || null;
      const proofOfAddressFile = proofOfAddress?.path || null;
      const hasExistingIdentityDocument =
        existing?.driversLicenseFile &&
        fs.existsSync(path.resolve(process.cwd(), existing.driversLicenseFile));
      const hasCurrentProofOfAddress =
        existing?.documentWorkflowVersion >= 2 &&
        existing?.sscFile &&
        fs.existsSync(path.resolve(process.cwd(), existing.sscFile));
      if (
        !(identityDocumentFile || hasExistingIdentityDocument) ||
        !(proofOfAddressFile || hasCurrentProofOfAddress)
      ) {
        removeUploadedFiles();
        return res.status(400).json({ error: 'Upload an identity document and proof of address.' });
      }

      if (existing) {
        // If a user resubmits KYC, remove replaced files from disk.
        ['driversLicenseFile', 'sscFile'].forEach((field) => {
          const oldPath = existing[field];
          const newPath =
            field === 'driversLicenseFile' ? identityDocumentFile : proofOfAddressFile;
          if (oldPath && newPath && oldPath !== newPath) {
            const absolutePath = resolveUploadPath(oldPath);
            if (absolutePath) {
              try {
                fs.unlinkSync(absolutePath);
              } catch (err) {
                console.error(`Failed to delete file: ${absolutePath}`, err);
              }
            }
          }
        });
      }

      const kycDoc = existing || new KYCSubmission({ email });
      kycDoc.fullName = legalName;
      kycDoc.phone = phoneNumber;
      kycDoc.dob = String(dob).trim();
      kycDoc.country = residenceCountry;
      kycDoc.address = residentialAddress;
      kycDoc.identityDocumentType = identityDocumentType;
      kycDoc.documentWorkflowVersion = 2;
      kycDoc.driversLicenseFile = identityDocumentFile || kycDoc.driversLicenseFile;
      kycDoc.sscFile = proofOfAddressFile || kycDoc.sscFile;
      kycDoc.kycStatus = 'pending';
      kycDoc.kycMessage = '';
      const submittedAt = new Date();
      kycDoc.date = submittedAt.toISOString();
      await kycDoc.save();
      await KYCSubmission.collection.updateOne({ _id: kycDoc._id }, { $unset: { ssn: '' } });
      await User.findByIdAndUpdate(req.user._id, {
        $set: { kycStatus: 'pending', kycUpdatedAt: submittedAt },
      });

      res.json({
        success: true,
        message: 'KYC submitted!',
        kyc: { id: String(kycDoc._id), email: kycDoc.email, kycStatus: kycDoc.kycStatus },
      });
    } catch (error) {
      res.status(500).json({ error: error.message || 'Failed to submit KYC' });
    }
  }
);

// 4. Get KYC status for a user
router.get('/kyc/status/:email', requireAuth, async (req, res) => {
  try {
    const email = String(req.params.email || '')
      .toLowerCase()
      .trim();
    if (email !== req.user.email)
      return res.status(403).json({ error: 'You may only access your own KYC status.' });
    const record = await KYCSubmission.findOne({ email })
      .select(
        'fullName email phone dob country address identityDocumentType documentWorkflowVersion kycStatus kycMessage date driversLicenseFile sscFile'
      )
      .lean();
    if (!record) {
      if (!['verified', 'rejected'].includes(req.user.kycStatus)) {
        return res.status(404).json({ error: 'Not found' });
      }

      return res.json({
        fullName: req.user.name,
        email: req.user.email,
        kycStatus: req.user.kycStatus,
        kycMessage:
          req.user.kycStatus === 'rejected'
            ? 'Your previous application is no longer available. Submit updated documents to request a new review.'
            : '',
        date: req.user.kycUpdatedAt,
        archived: true,
        hasIdentityDocument: false,
        hasSecondaryDocument: false,
      });
    }
    return res.json({
      fullName: record.fullName,
      email: record.email,
      phone: record.phone,
      dob: record.dob,
      country: record.country,
      address: record.address,
      identityDocumentType: record.identityDocumentType,
      documentWorkflowVersion: record.documentWorkflowVersion,
      kycStatus: record.kycStatus,
      kycMessage: record.kycMessage,
      date: record.date,
      hasIdentityDocument: Boolean(record.driversLicenseFile),
      hasSecondaryDocument: Boolean(record.sscFile),
    });
  } catch (error) {
    res.status(500).json({ error: error.message || 'Failed to fetch KYC status' });
  }
});

// --- ADMIN ROUTES WITH SECURITY ---
function requireAdminKey(req, res, next) {
  return res
    .status(410)
    .json({ error: 'This legacy admin route is disabled. Use the authenticated admin API.' });
}

// 5. Admin: Get all KYC submissions
router.get('/admin/kyc/all', requireAdminKey, async (_req, res) => {
  try {
    const docs = await KYCSubmission.find({}).lean();
    const byEmail = docs.reduce((acc, doc) => {
      acc[doc.email] = doc;
      return acc;
    }, {});
    res.json(byEmail);
  } catch (error) {
    res.status(500).json({ error: error.message || 'Failed to fetch KYC submissions' });
  }
});

// 6. Admin: Verify or reject KYC
router.post('/admin/kyc/verify', requireAdminKey, async (req, res) => {
  try {
    const { status, message } = req.body;
    const email = String(req.body?.email || '')
      .toLowerCase()
      .trim();
    const kyc = await KYCSubmission.findOne({ email });
    if (!kyc) return res.status(404).json({ error: 'Not found' });

    kyc.kycStatus = status;
    kyc.kycMessage = message || '';
    await kyc.save();

    res.json({ success: true, kyc: kyc.toObject() });
  } catch (error) {
    res.status(500).json({ error: error.message || 'Failed to update KYC status' });
  }
});

// 7. Admin: Add or update admin note
router.post('/admin/kyc/note', requireAdminKey, async (req, res) => {
  try {
    const { note } = req.body;
    const email = String(req.body?.email || '')
      .toLowerCase()
      .trim();
    const kyc = await KYCSubmission.findOne({ email });
    if (!kyc) return res.status(404).json({ error: 'Not found' });

    kyc.adminNote = note || '';
    await kyc.save();

    res.json({ success: true, kyc: kyc.toObject() });
  } catch (error) {
    res.status(500).json({ error: error.message || 'Failed to save admin note' });
  }
});

// 8. Admin: Delete KYC record + files
router.post('/admin/kyc/delete', requireAdminKey, async (req, res) => {
  try {
    const email = String(req.body?.email || '')
      .toLowerCase()
      .trim();
    const record = await KYCSubmission.findOne({ email }).lean();
    if (!record) return res.status(404).json({ error: 'Not found' });

    ['driversLicenseFile', 'sscFile'].forEach((field) => {
      if (record[field]) {
        const filePath = resolveUploadPath(record[field]);
        if (filePath) {
          try {
            fs.unlinkSync(filePath);
          } catch (err) {
            console.error(`Failed to delete file: ${filePath}`, err);
          }
        }
      }
    });

    await KYCSubmission.deleteOne({ email });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message || 'Failed to delete KYC submission' });
  }
});

export default router;
