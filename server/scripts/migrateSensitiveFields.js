import dotenv from 'dotenv';
import mongoose from 'mongoose';
import KYCSubmission from '../models/KYCSubmission.js';
import User2FASecret from '../models/User2FASecret.js';
import { encryptSensitiveValue } from '../services/SensitiveFieldService.js';

dotenv.config();

const run = async () => {
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/crypto_app');
  const kycRecords = await KYCSubmission.collection
    .find({ ssn: { $type: 'string', $ne: '' } })
    .toArray();
  let kycMigrated = 0;
  for (const record of kycRecords) {
    if (String(record.ssn).startsWith('v1:')) continue;
    await KYCSubmission.collection.updateOne(
      { _id: record._id },
      { $set: { ssnEncrypted: encryptSensitiveValue(record.ssn) }, $unset: { ssn: '' } }
    );
    kycMigrated += 1;
  }

  const secrets = await User2FASecret.collection
    .find({ secretBase32: { $type: 'string', $ne: '' } })
    .toArray();
  let secretsMigrated = 0;
  for (const record of secrets) {
    if (String(record.secretBase32).startsWith('v1:')) continue;
    await User2FASecret.collection.updateOne(
      { _id: record._id },
      {
        $set: { secretEncrypted: encryptSensitiveValue(record.secretBase32) },
        $unset: { secretBase32: '' },
      }
    );
    secretsMigrated += 1;
  }

  console.log(`Encrypted ${kycMigrated} KYC SSNs and ${secretsMigrated} 2FA seeds.`);
};

run()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
