import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  getUploadMimeType,
  isSupportedAttachmentMimeType,
  resolveUploadPath,
  uploadsRoot,
} from './UploadStorage.js';

test('support attachments accept common image and document types but reject active content', () => {
  assert.equal(isSupportedAttachmentMimeType('image/png'), true);
  assert.equal(isSupportedAttachmentMimeType('application/pdf'), true);
  assert.equal(
    isSupportedAttachmentMimeType(
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ),
    true
  );
  assert.equal(isSupportedAttachmentMimeType('image/svg+xml'), false);
  assert.equal(isSupportedAttachmentMimeType('text/html'), false);
});

test('KYC preview identifies legacy uploads without file extensions', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'crypto-uploads-test-'));
  const filePath = path.join(directory, 'legacy-document');
  try {
    fs.writeFileSync(filePath, Buffer.from('%PDF-1.7\n'));
    assert.equal(getUploadMimeType(filePath), 'application/pdf');
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('uploads moved to the configured directory remain resolvable by filename', () => {
  const fileName = `upload-storage-test-${crypto.randomUUID()}`;
  const currentPath = path.join(uploadsRoot, fileName);
  const oldPath = path.join(os.tmpdir(), fileName);
  try {
    fs.writeFileSync(currentPath, 'test');
    assert.equal(resolveUploadPath(currentPath), currentPath);
    assert.equal(resolveUploadPath(oldPath), currentPath);
    assert.equal(resolveUploadPath(path.join(uploadsRoot, '..', 'missing-upload')), null);
  } finally {
    fs.rmSync(currentPath, { force: true });
  }
});
