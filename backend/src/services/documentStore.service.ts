import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type { Readable } from 'stream';
import mongoose from 'mongoose';
import sharp from 'sharp';
import { ApiError } from '../utils/ApiError.util.js';
import { logger } from '../config/logger.js';
import { storedFileName } from '../utils/documentFile.util.js';

/**
 * Private identity/vehicle documents (owner decision, 1 Dec 2026): kept only until reviewed.
 * Images are re-encoded (auto-rotated, ≤ ~250 KB, EXIF/GPS stripped) and stored in the existing
 * MongoDB (GridFS bucket "documents") — never on the host disk, never at a public URL. Files are
 * deleted RETENTION_DAYS after the review decision; total storage is capped.
 * Extracted text fields are NOT touched here (their retention period is pending LJ approval).
 */
const BUCKET = 'documents';
const TARGET_BYTES = 250 * 1024;
const MAX_PDF_BYTES = 2 * 1024 * 1024;
const PURGES = 'document_purges';
export const RETENTION_DAYS = 30;
export const capBytes = () => Number(process.env.DOCUMENT_STORE_CAP_MB || 100) * 1024 * 1024;

/** Where multer writes uploads before they are processed (deleted right after). */
export const TEMP_UPLOAD_DIR = path.join(process.cwd(), 'private_uploads', 'tmp');
/** Pre-GridFS uploads that may still be on disk (read-only fallback). */
const LEGACY_DIRS = [path.join(process.cwd(), 'private_uploads'), path.join(process.cwd(), 'uploads')];

const db = () => {
  const handle = mongoose.connection.db;
  if (!handle) throw new ApiError(503, 'Document storage is not available right now');
  return handle;
};
const bucket = () => new mongoose.mongo.GridFSBucket(db(), { bucketName: BUCKET });
const files = () => db().collection(`${BUCKET}.files`);
const safeName = (name: string) => /^[A-Za-z0-9._-]{1,120}$/.test(name) && !name.includes('..');

export type DocumentState = 'stored' | 'legacy' | 'not_retained' | 'missing';

/** Adds where each listed document is now, so reviewers see "deleted after decision" or "missing". */
export async function withDocumentState<T extends { file: string }>(docs: T[]): Promise<(T & { state: DocumentState })[]> {
  return Promise.all(docs.map(async (d) => ({ ...d, state: await DocumentStore.state(d.file) })));
}

async function compress(tempPath: string, mimetype: string): Promise<{ buffer: Buffer; contentType: string; ext: string }> {
  if (mimetype === 'application/pdf') {
    const buffer = await fs.promises.readFile(tempPath);
    if (buffer.length > MAX_PDF_BYTES) {
      throw new ApiError(413, 'PDF documents must be 2 MB or smaller. A clear photo of the document also works.');
    }
    return { buffer, contentType: 'application/pdf', ext: '.pdf' };
  }
  let last: Buffer | null = null;
  for (const [side, quality] of [
    [1600, 72],
    [1280, 65],
    [1024, 60],
    [800, 55],
  ] as const) {
    // rotate() applies EXIF orientation; without withMetadata() sharp writes no EXIF/GPS/ICC data.
    last = await sharp(tempPath, { failOn: 'error' })
      .rotate()
      .resize({ width: side, height: side, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality, mozjpeg: true })
      .toBuffer();
    if (last.length <= TARGET_BYTES) break;
  }
  return { buffer: last!, contentType: 'image/jpeg', ext: '.jpg' };
}

export async function storedBytes(): Promise<number> {
  const [row] = await files()
    .aggregate([{ $group: { _id: null, total: { $sum: '$length' } } }])
    .toArray();
  return Number(row?.total || 0);
}

async function tellSystemAdminsStorageIsFull(used: number) {
  try {
    const { User, UserRole, AdminRole } = await import('../models/user.model.js');
    const { NotificationService } = await import('./notification.service.js');
    const admins = await User.find({ role: UserRole.ADMIN, adminRole: AdminRole.SYSTEM_ADMIN, accountStatus: 'active' }).select('_id');
    for (const a of admins) {
      await NotificationService.publishNotification({
        userId: a._id.toString(),
        title: 'Document uploads paused: private storage is full',
        message: `Stored documents use ${(used / 1048576).toFixed(1)} MB of the ${(capBytes() / 1048576).toFixed(0)} MB limit. Review pending documents (files are deleted ${RETENTION_DAYS} days after a decision) or raise DOCUMENT_STORE_CAP_MB.`,
        dedupKey: 'document-store-full',
      } as any).catch(() => undefined);
    }
  } catch (err: any) {
    logger.warn(`[DocumentStore] could not alert system admins: ${err?.message || err}`);
  }
}

export class DocumentStore {
  /**
   * Store an uploaded file that has ALREADY been validated and read by OCR from its temp path.
   * Re-encodes it, writes it to private storage and deletes the temp file (always, even on error).
   * Returns the reference saved on the owner's record.
   */
  static async persist(
    file: { path: string; mimetype: string; size?: number },
    owner: { userId: string | mongoose.Types.ObjectId; kind: string }
  ): Promise<string> {
    try {
      const { buffer, contentType, ext } = await compress(file.path, file.mimetype);
      const used = await storedBytes();
      if (used + buffer.length > capBytes()) {
        await tellSystemAdminsStorageIsFull(used);
        throw new ApiError(503, 'Document uploads are paused because private storage is full. An administrator has been told; please try again later.');
      }
      const name = `doc_${Date.now()}_${crypto.randomBytes(12).toString('hex')}${ext}`;
      await new Promise<void>((resolve, reject) => {
        const up = bucket().openUploadStream(name, {
          metadata: {
            ownerId: new mongoose.Types.ObjectId(String(owner.userId)),
            kind: owner.kind,
            contentType,
            originalBytes: file.size ?? null,
            storedAt: new Date(),
          },
        });
        up.once('finish', () => resolve());
        up.once('error', reject);
        up.end(buffer);
      });
      return `/api/documents/serve?file=${name}`;
    } catch (err: any) {
      if (err instanceof ApiError) throw err;
      logger.warn(`[DocumentStore] could not store ${owner.kind}: ${err?.message || err}`);
      throw new ApiError(400, 'This file could not be read as an image. Please upload a clear JPG, PNG or WEBP photo.');
    } finally {
      await fs.promises.unlink(file.path).catch(() => undefined);
    }
  }

  /** Where a referenced file is now. */
  static async state(fileName: string): Promise<DocumentState> {
    if (!safeName(fileName)) return 'missing';
    if (await files().findOne({ filename: fileName }, { projection: { _id: 1 } })) return 'stored';
    if (LEGACY_DIRS.some((d) => fs.existsSync(path.join(d, fileName)))) return 'legacy';
    if (await db().collection(PURGES).findOne({ file: fileName }, { projection: { _id: 1 } })) return 'not_retained';
    return 'missing';
  }

  /** A readable stream for a stored or legacy file, or the reason there is none. */
  static async open(fileName: string): Promise<{ stream: Readable; contentType: string } | { state: 'not_retained' | 'missing' }> {
    if (!safeName(fileName)) return { state: 'missing' };
    const doc = await files().findOne({ filename: fileName });
    if (doc) {
      return { stream: bucket().openDownloadStream(doc._id), contentType: String(doc.metadata?.contentType || 'application/octet-stream') };
    }
    for (const dir of LEGACY_DIRS) {
      const p = path.join(dir, fileName);
      if (fs.existsSync(p)) {
        const ext = path.extname(fileName).toLowerCase();
        const types: Record<string, string> = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.pdf': 'application/pdf' };
        return { stream: fs.createReadStream(p), contentType: types[ext] || 'application/octet-stream' };
      }
    }
    const purged = await db().collection(PURGES).findOne({ file: fileName }, { projection: { _id: 1 } });
    return { state: purged ? 'not_retained' : 'missing' };
  }

  /** The review decision was made: the owner's stored files are deleted RETENTION_DAYS later. */
  static async markDecided(ownerId: string | mongoose.Types.ObjectId, at = new Date()): Promise<void> {
    if (!mongoose.isValidObjectId(String(ownerId))) return;
    await files().updateMany({ 'metadata.ownerId': new mongoose.Types.ObjectId(String(ownerId)) }, { $set: { 'metadata.decidedAt': at } });
  }

  /** Deletes stored files whose decision is older than the retention period. */
  static async purgeExpired(now = new Date()): Promise<number> {
    const cutoff = new Date(now.getTime() - RETENTION_DAYS * 86_400_000);
    const expired = await files().find({ 'metadata.decidedAt': { $lte: cutoff } }).toArray();
    for (const doc of expired) {
      await bucket()
        .delete(doc._id)
        .catch(() => undefined);
      await db()
        .collection(PURGES)
        .updateOne(
          { file: doc.filename },
          { $set: { file: doc.filename, ownerId: doc.metadata?.ownerId, kind: doc.metadata?.kind, decidedAt: doc.metadata?.decidedAt, purgedAt: now } },
          { upsert: true }
        );
    }
    if (expired.length) logger.info(`[DocumentStore] deleted ${expired.length} document(s) ${RETENTION_DAYS} days after their review decision`);
    return expired.length;
  }

  /** Removes temp uploads left behind by a failed request (older than an hour). */
  static async sweepTemp(now = Date.now()): Promise<void> {
    const entries = await fs.promises.readdir(TEMP_UPLOAD_DIR).catch(() => [] as string[]);
    for (const name of entries) {
      const p = path.join(TEMP_UPLOAD_DIR, name);
      const st = await fs.promises.stat(p).catch(() => null);
      if (st?.isFile() && now - st.mtimeMs > 3_600_000) await fs.promises.unlink(p).catch(() => undefined);
    }
  }

  /** Deletes a stored file that a newer upload replaced (legacy disk files are left alone). */
  static async discard(ref: unknown): Promise<void> {
    const name = storedFileName(ref);
    if (!name) return;
    const doc = await files().findOne({ filename: name }, { projection: { _id: 1 } });
    if (doc) await bucket().delete(doc._id).catch(() => undefined);
  }

  static async usage(): Promise<{ usedBytes: number; capBytes: number }> {
    return { usedBytes: await storedBytes(), capBytes: capBytes() };
  }
}
