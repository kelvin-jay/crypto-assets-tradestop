import fs from 'node:fs';
import path from 'node:path';

export const uploadsRoot = path.resolve(
  process.env.UPLOADS_DIR || path.join(process.cwd(), 'uploads')
);

fs.mkdirSync(uploadsRoot, { recursive: true });

export const supportAttachmentMimeTypes = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/heic',
  'image/heif',
  'image/avif',
  'image/bmp',
  'image/tiff',
  'application/pdf',
  'text/plain',
  'text/csv',
  'application/csv',
  'application/rtf',
  'text/rtf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
]);

export const isSupportedAttachmentMimeType = (mimeType) =>
  supportAttachmentMimeTypes.has(String(mimeType || '').toLowerCase());

export const resolveUploadPath = (storedPath) => {
  if (!storedPath) return null;
  const resolvedStoredPath = path.resolve(process.cwd(), String(storedPath));
  const storedPathRelative = path.relative(uploadsRoot, resolvedStoredPath);
  const candidates = [resolvedStoredPath];
  if (
    storedPathRelative === '..' ||
    storedPathRelative.startsWith(`..${path.sep}`) ||
    path.isAbsolute(storedPathRelative)
  ) {
    const storedFileName = path.basename(String(storedPath).replace(/\\/g, '/'));
    if (storedFileName && storedFileName !== '.' && storedFileName !== '..') {
      candidates.push(path.resolve(uploadsRoot, storedFileName));
    }
  }

  for (const candidate of candidates) {
    const relative = path.relative(uploadsRoot, candidate);
    if (
      relative === '..' ||
      relative.startsWith(`..${path.sep}`) ||
      path.isAbsolute(relative)
    ) {
      continue;
    }
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
  }

  return null;
};

const uploadMimeTypesByExtension = new Map([
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.png', 'image/png'],
  ['.webp', 'image/webp'],
  ['.gif', 'image/gif'],
  ['.heic', 'image/heic'],
  ['.heif', 'image/heif'],
  ['.avif', 'image/avif'],
  ['.bmp', 'image/bmp'],
  ['.tif', 'image/tiff'],
  ['.tiff', 'image/tiff'],
  ['.pdf', 'application/pdf'],
]);

export const getUploadMimeType = (filePath) => {
  const extensionMimeType = uploadMimeTypesByExtension.get(path.extname(filePath).toLowerCase());
  if (extensionMimeType) return extensionMimeType;

  const descriptor = fs.openSync(filePath, 'r');
  const header = Buffer.alloc(12);
  let bytesRead;
  try {
    bytesRead = fs.readSync(descriptor, header, 0, header.length, 0);
  } finally {
    fs.closeSync(descriptor);
  }

  if (bytesRead >= 3 && header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff) {
    return 'image/jpeg';
  }
  if (bytesRead >= 8 && header.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    return 'image/png';
  }
  if (bytesRead >= 12 && header.toString('ascii', 0, 4) === 'RIFF' && header.toString('ascii', 8, 12) === 'WEBP') {
    return 'image/webp';
  }
  if (bytesRead >= 5 && header.toString('ascii', 0, 5) === '%PDF-') return 'application/pdf';
  return 'application/octet-stream';
};
