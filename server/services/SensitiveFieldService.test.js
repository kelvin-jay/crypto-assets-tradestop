import assert from 'node:assert/strict';
import test from 'node:test';
import {
  decryptSensitiveBuffer,
  encryptSensitiveBuffer,
} from './SensitiveFieldService.js';

test('sensitive document buffers round-trip without changing binary data', () => {
  const previousKey = process.env.KYC_ENCRYPTION_KEY;
  process.env.KYC_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString('hex');
  const document = Buffer.from([0, 255, 13, 10, 128, 42]);
  try {
    assert.deepEqual(decryptSensitiveBuffer(encryptSensitiveBuffer(document)), document);
  } finally {
    if (previousKey === undefined) delete process.env.KYC_ENCRYPTION_KEY;
    else process.env.KYC_ENCRYPTION_KEY = previousKey;
  }
});

test('sensitive document buffers reject invalid or modified ciphertext', () => {
  const previousKey = process.env.KYC_ENCRYPTION_KEY;
  process.env.KYC_ENCRYPTION_KEY = Buffer.alloc(32, 9).toString('hex');
  try {
    assert.throws(() => decryptSensitiveBuffer(Buffer.alloc(10)), /encrypted format/i);
    const encrypted = encryptSensitiveBuffer(Buffer.from('document'));
    encrypted[encrypted.length - 1] ^= 1;
    assert.throws(() => decryptSensitiveBuffer(encrypted));
  } finally {
    if (previousKey === undefined) delete process.env.KYC_ENCRYPTION_KEY;
    else process.env.KYC_ENCRYPTION_KEY = previousKey;
  }
});
