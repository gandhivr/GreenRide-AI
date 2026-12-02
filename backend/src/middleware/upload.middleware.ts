import multer from 'multer';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';

// Temporary only: every upload is read (OCR), re-encoded into private database storage and deleted
// (DocumentStore). Older files directly in private_uploads/ are legacy and read-only.
// UPLOAD_ROOT lets tests use a folder they own instead of the developer's backend/ folder.
const privateUploadDir = () => path.join(process.env.UPLOAD_ROOT || process.cwd(), 'private_uploads', 'tmp');

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    // Re-created on demand: a cleaned or wiped folder must not break uploads until a restart.
    const dir = privateUploadDir();
    fs.mkdir(dir, { recursive: true }, (err) => cb(err, dir));
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const randomHex = crypto.randomBytes(12).toString('hex');
    const safeName = `doc_${Date.now()}_${randomHex}${ext}`;
    cb(null, safeName);
  },
});

export const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB limit per file
  fileFilter: (_req, file, cb) => {
    const originalName = file.originalname;

    // Path traversal check
    if (originalName.includes('..') || originalName.includes('/') || originalName.includes('\\')) {
      return cb(new Error('Invalid filename. Path traversal characters are forbidden.'));
    }

    // Double extension check (e.g. payload.php.jpg)
    const parts = originalName.split('.');
    if (parts.length > 2) {
      const forbiddenExts = ['php', 'exe', 'bat', 'cmd', 'sh', 'js', 'py', 'pl', 'cgi', 'html', 'htm', 'asp', 'aspx', 'jsp'];
      const hasForbiddenInter = parts.slice(1, -1).some((p) => forbiddenExts.includes(p.toLowerCase()));
      if (hasForbiddenInter) {
        return cb(new Error('Suspicious multi-extension file name rejected.'));
      }
    }

    const allowedMimeTypes = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
    const allowedExts = ['.jpg', '.jpeg', '.png', '.webp', '.pdf'];
    const ext = path.extname(originalName).toLowerCase();

    if (allowedMimeTypes.includes(file.mimetype) && allowedExts.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Only JPG, PNG, WEBP images and PDF files are allowed.'));
    }
  },
});

/**
 * Validates the file header magic bytes to prevent MIME-type spoofing
 */
export const validateMagicBytes = (filePath: string): boolean => {
  if (!fs.existsSync(filePath)) return false;
  try {
    const buffer = Buffer.alloc(12);
    const fd = fs.openSync(filePath, 'r');
    fs.readSync(fd, buffer, 0, 12, 0);
    fs.closeSync(fd);

    const ext = path.extname(filePath).toLowerCase();

    // JPEG magic bytes: FF D8 FF
    if (ext === '.jpg' || ext === '.jpeg') {
      return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    }

    // PNG magic bytes: 89 50 4E 47 (0x89 'P' 'N' 'G')
    if (ext === '.png') {
      return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
    }

    // WEBP magic bytes: RIFF (52 49 46 46) ... WEBP (57 45 42 50)
    if (ext === '.webp') {
      return (
        buffer[0] === 0x52 &&
        buffer[1] === 0x49 &&
        buffer[2] === 0x46 &&
        buffer[3] === 0x46 &&
        buffer[8] === 0x57 &&
        buffer[9] === 0x45 &&
        buffer[10] === 0x42 &&
        buffer[11] === 0x50
      );
    }

    // PDF magic bytes: %PDF (25 50 44 46)
    if (ext === '.pdf') {
      return buffer[0] === 0x25 && buffer[1] === 0x50 && buffer[2] === 0x44 && buffer[3] === 0x46;
    }

    return false;
  } catch (_err) {
    return false;
  }
};
