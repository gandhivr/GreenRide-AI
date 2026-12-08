import multer from 'multer';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';
import { ApiError } from '../utils/ApiError.util.js';
import { validateMagicBytes } from './upload.middleware.js';

/**
 * N13: the roster import takes a CSV or a text PDF. The shared document upload only allows images and
 * PDFs, so a CSV used to end in a 500 "Invalid file type". Rejections here are a clear
 * 400 ROSTER_FILE_REJECTED. Temp files live under UPLOAD_ROOT and are deleted right after the import.
 */
const tmpDir = () => path.join(process.env.UPLOAD_ROOT || process.cwd(), 'private_uploads', 'tmp');

const ALLOWED_EXT = ['.csv', '.pdf'];
const ALLOWED_MIME = ['text/csv', 'application/vnd.ms-excel', 'application/csv', 'text/plain', 'application/pdf'];
export const ROSTER_MAX_BYTES = 5 * 1024 * 1024;

const reject = (message: string) => ApiError.withCode(400, message, 'ROSTER_FILE_REJECTED');

const rosterMulter = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => {
      const dir = tmpDir();
      fs.mkdir(dir, { recursive: true }, (err) => cb(err, dir));
    },
    filename: (_req, file, cb) => {
      cb(null, `roster_${Date.now()}_${crypto.randomBytes(12).toString('hex')}${path.extname(file.originalname).toLowerCase()}`);
    },
  }),
  limits: { fileSize: ROSTER_MAX_BYTES, files: 1 },
  fileFilter: (_req, file, cb) => {
    const name = file.originalname || '';
    if (name.includes('..') || name.includes('/') || name.includes('\\')) return cb(reject('Invalid file name.'));
    const ext = path.extname(name).toLowerCase();
    if (!ALLOWED_EXT.includes(ext) || !ALLOWED_MIME.includes(file.mimetype)) {
      return cb(reject('Upload the roster as a .csv file or a text-based .pdf.'));
    }
    if (ext === '.pdf' && file.mimetype !== 'application/pdf') return cb(reject('That file is not a PDF.'));
    cb(null, true);
  },
});

/** A CSV must be text: no NUL bytes in its first 4 KB. */
function looksLikeText(filePath: string): boolean {
  const fd = fs.openSync(filePath, 'r');
  try {
    const buf = Buffer.alloc(4096);
    const n = fs.readSync(fd, buf, 0, buf.length, 0);
    return n > 0 && !buf.subarray(0, n).includes(0);
  } finally {
    fs.closeSync(fd);
  }
}

/** multipart field `file` (+ optional text field `instituteCode`). */
export function rosterUpload(req: Request, res: Response, next: NextFunction) {
  rosterMulter.single('file')(req, res, (err: unknown) => {
    if (err) {
      if (err instanceof ApiError) return next(err);
      if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
        return next(reject(`The roster file is larger than ${ROSTER_MAX_BYTES / 1024 / 1024} MB.`));
      }
      return next(reject('The roster file could not be read.'));
    }
    const file = req.file;
    if (!file) return next();
    const ext = path.extname(file.originalname).toLowerCase();
    const ok = ext === '.pdf' ? validateMagicBytes(file.path) : looksLikeText(file.path);
    if (!ok) {
      fs.promises.unlink(file.path).catch(() => undefined);
      return next(reject(ext === '.pdf' ? 'That file is not a valid PDF.' : 'That file is not a text CSV.'));
    }
    next();
  });
}
