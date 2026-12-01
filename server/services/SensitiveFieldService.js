import crypto from 'node:crypto';

const getEncryptionKey = () => {
  const rawKey = String(process.env.KYC_ENCRYPTION_KEY || '').trim();
  const key = /^[a-f\d]{64}$/i.test(rawKey)
    ? Buffer.from(rawKey, 'hex')
    : Buffer.from(rawKey, 'base64');
  if (key.length !== 32) {
    const error = new Error('Sensitive-data encryption is not configured on the server.');
    error.status = 503;
    throw error;
  }
  return key;
};

export const encryptSensitiveValue = (value) => {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getEncryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(String(value), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('base64')}:${tag.toString('base64')}:${ciphertext.toString('base64')}`;
};

export const decryptSensitiveValue = (value) => {
  const [version, ivText, tagText, dataText] = String(value || '').split(':');
  if (version !== 'v1' || !ivText || !tagText || !dataText) {
    throw new Error('Sensitive value is not in the supported encrypted format.');
  }
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    getEncryptionKey(),
    Buffer.from(ivText, 'base64')
  );
  decipher.setAuthTag(Buffer.from(tagText, 'base64'));
  return Buffer.concat([
    decipher.update(Buffer.from(dataText, 'base64')),
    decipher.final(),
  ]).toString('utf8');
};
