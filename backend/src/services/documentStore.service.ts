import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type { Readable } from 'stream';
import mongoose from 'mongoose';
import sharp from 'sharp';
import { ApiError } from '../utils/ApiError.util.js';
import { logger } from '../config/logger.js';
import { storedFileName, documentsForUser } from '../utils/documentFile.util.js';

/**
 * Private identity/vehicle documents (owner decision, 1 Dec 2026): kept only until reviewed.
 * Images are re-encoded (auto-rotated, ≤ ~250 KB, EXIF/GPS stripped) and stored in the existing
 * MongoDB (GridFS bucket "documents") — never on the host disk, never at a public URL. Files are
 * deleted RETENTION_DAYS after the review decision of the record they belong to; total storage is
 * capped. Extracted text fields are NOT touched here (their retention period is pending LJ approval).
 */
const BUCKET = 'documents';
const TARGET_BYTES = 250 * 1024;
const PURGES = 'document_purges';
/** Pre-GridFS files on disk that a review decision has started the retention clock for. */
const LEGACY = 'document_legacy';
export const RETENTION_DAYS = 30;
export const capBytes = () => Number(process.env.DOCUMENT_STORE_CAP_MB || 100) * 1024 * 1024;

/** Root of the local upload folders; tests point it at their own temp folder (never the developer's). */
export const uploadRoot = () => process.env.UPLOAD_ROOT || process.cwd();
/** Where multer writes uploads before they are processed (deleted right after). */
export const tempUploadDir = () => path.join(uploadRoot(), 'private_uploads', 'tmp');
/** Pre-GridFS uploads that may still be on disk. */
const legacyDirs = () => [path.join(uploadRoot(), 'private_uploads'), path.join(uploadRoot(), 'uploads')];

/** Kinds that belong to the driver review (the passenger's own ID card is a separate review). */
export const DRIVER_DOCUMENT_KINDS = ['license_front', 'license_back', 'student_id_front', 'student_id_back', 'rc_front', 'rc_back', 'vehicle_photo', 'insurance'];

const db = () => {
  const handle = mongoose.connection.db;
  if (!handle) throw new ApiError(503, 'Document storage is not available right now');
  return handle;
};
const bucket = () => new mongoose.mongo.GridFSBucket(db(), { bucketName: BUCKET });
const files = () => db().collection(`${BUCKET}.files`);
const safeName = (name: string) => /^[A-Za-z0-9._-]{1,120}$/.test(name) && !name.includes('..');
const namesOf = (refs: unknown[]) => [...new Set(refs.map((r) => storedFileName(r)).filter((n) => n && safeName(n)))];
const legacyPathOf = (name: string) => legacyDirs().map((d) => path.join(d, name)).find((p) => fs.existsSync(p));

export type DocumentState = 'stored' | 'legacy' | 'not_retained' | 'missing';

/** Adds where each listed document is now, so reviewers see "deleted after decision" or "missing". */
export async function withDocumentState<T extends { file: string }>(docs: T[]): Promise<(T & { state: DocumentState })[]> {
  return Promise.all(docs.map(async (d) => ({ ...d, state: await DocumentStore.state(d.file) })));
}

/** Every document reference that belongs to a user's driver review (profile + vehicles). */
export async function driverDocumentRefs(userId: string | mongoose.Types.ObjectId): Promise<string[]> {
  return (await documentsForUser(userId)).filter((d) => DRIVER_DOCUMENT_KINDS.includes(d.kind)).map((d) => d.file);
}

/** Deletes whatever multer wrote for this request that processing did not already consume. */
export async function removeRequestUploads(req: { file?: { path?: string }; files?: unknown }): Promise<void> {
  const list: { path?: string }[] = [];
  if (req.file) list.push(req.file);
  const f = req.files as any;
  if (Array.isArray(f)) list.push(...f);
  else if (f && typeof f === 'object') for (const arr of Object.values(f)) if (Array.isArray(arr)) list.push(...(arr as any[]));
  await Promise.all(list.map((x) => (x?.path ? fs.promises.unlink(x.path).catch(() => undefined) : undefined)));
}

class UnreadableUpload extends Error {}

async function compress(tempPath: string, mimetype: string): Promise<{ buffer: Buffer; contentType: string; ext: string }> {
  if (mimetype === 'application/pdf' || tempPath.toLowerCase().endsWith('.pdf')) {
    // A PDF can carry author/device metadata and the original camera photo with its GPS EXIF, which
    // cannot be stripped reliably here; ask for a photo instead (owner decision: EXIF stripped).
    throw new ApiError(415, 'Please upload a photo (JPG, PNG or WEBP) of the document. PDFs are not accepted because they can carry hidden location data.');
  }
  let last: Buffer | null = null;
  try {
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
  } catch (err: any) {
    throw new UnreadableUpload(err?.message || String(err));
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
   * Returns the reference saved on the owner's record. Known limit: the cap is checked per upload,
   * so simultaneous uploads can pass it by a few files (each ≤ ~250 KB).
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
      if (err instanceof UnreadableUpload) {
        logger.warn(`[DocumentStore] unreadable ${owner.kind}: ${err.message}`);
        throw new ApiError(400, 'This file could not be read as an image. Please upload a clear JPG, PNG or WEBP photo.');
      }
      // Storage/database trouble is not the uploader's fault: say so (review #13).
      logger.error(`[DocumentStore] could not store ${owner.kind}: ${err?.message || err}`);
      throw new ApiError(503, 'The document could not be saved right now. Please try again in a few minutes.');
    } finally {
      await fs.promises.unlink(file.path).catch(() => undefined);
    }
  }

  /** Where a referenced file is now. */
  static async state(fileName: string): Promise<DocumentState> {
    if (!safeName(fileName)) return 'missing';
    if (await files().findOne({ filename: fileName }, { projection: { _id: 1 } })) return 'stored';
    if (legacyPathOf(fileName)) return 'legacy';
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
    const p = legacyPathOf(fileName);
    if (p) {
      const ext = path.extname(fileName).toLowerCase();
      const types: Record<string, string> = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.pdf': 'application/pdf' };
      return { stream: fs.createReadStream(p), contentType: types[ext] || 'application/octet-stream' };
    }
    const purged = await db().collection(PURGES).findOne({ file: fileName }, { projection: { _id: 1 } });
    return { state: purged ? 'not_retained' : 'missing' };
  }

  /**
   * The review of ONE record was decided (review #6): only the files that record references start
   * the RETENTION_DAYS clock — never the owner's other documents.
   */
  static async markDecided(refs: unknown[], at = new Date()): Promise<void> {
    const names = namesOf(refs);
    if (!names.length) return;
    await files().updateMany({ filename: { $in: names } }, { $set: { 'metadata.decidedAt': at } });
    const inStore = new Set((await files().find({ filename: { $in: names } }, { projection: { filename: 1 } }).toArray()).map((d) => d.filename));
    for (const name of names) {
      if (!inStore.has(name) && legacyPathOf(name)) {
        await db().collection(LEGACY).updateOne({ file: name }, { $set: { file: name, decidedAt: at } }, { upsert: true });
      }
    }
  }

  /** The record went back to review (re-upload, correction request, new evaluation): stop the clock (reviews #7, #8). */
  static async reopen(refs: unknown[]): Promise<void> {
    const names = namesOf(refs);
    if (!names.length) return;
    await files().updateMany({ filename: { $in: names } }, { $unset: { 'metadata.decidedAt': '' } });
    await db().collection(LEGACY).deleteMany({ file: { $in: names } });
  }

  /** Deletes files (stored or legacy disk copies) whose decision is older than the retention period. */
  static async purgeExpired(now = new Date()): Promise<number> {
    const cutoff = new Date(now.getTime() - RETENTION_DAYS * 86_400_000);
    const tombstone = (file: string, extra: Record<string, unknown>) =>
      db().collection(PURGES).updateOne({ file }, { $set: { file, ...extra, purgedAt: now } }, { upsert: true });
    const expired = await files().find({ 'metadata.decidedAt': { $lte: cutoff } }).toArray();
    for (const doc of expired) {
      await bucket()
        .delete(doc._id)
        .catch(() => undefined);
      await tombstone(doc.filename, { ownerId: doc.metadata?.ownerId, kind: doc.metadata?.kind, decidedAt: doc.metadata?.decidedAt });
    }
    const legacy = await db().collection(LEGACY).find({ decidedAt: { $lte: cutoff } }).toArray();
    for (const row of legacy) {
      for (const dir of legacyDirs()) await fs.promises.unlink(path.join(dir, String(row.file))).catch(() => undefined);
      await tombstone(String(row.file), { decidedAt: row.decidedAt, legacy: true });
      await db().collection(LEGACY).deleteOne({ _id: row._id });
    }
    const total = expired.length + legacy.length;
    if (total) logger.info(`[DocumentStore] deleted ${total} document(s) ${RETENTION_DAYS} days after their review decision`);
    return total;
  }

  /** Removes temp uploads left behind by a failed or aborted request. */
  static async sweepTemp(now = Date.now(), olderThanMs = 15 * 60_000): Promise<void> {
    const dir = tempUploadDir();
    const entries = await fs.promises.readdir(dir).catch(() => [] as string[]);
    for (const name of entries) {
      const p = path.join(dir, name);
      const st = await fs.promises.stat(p).catch(() => null);
      if (st?.isFile() && now - st.mtimeMs > olderThanMs) await fs.promises.unlink(p).catch(() => undefined);
    }
  }

  /** Deletes a file that a newer upload replaced or that a failed request created (stored or legacy disk copy). */
  static async discard(ref: unknown): Promise<void> {
    const name = storedFileName(ref);
    if (!name || !safeName(name)) return;
    const doc = await files().findOne({ filename: name }, { projection: { _id: 1 } });
    if (doc) {
      await bucket()
        .delete(doc._id)
        .catch(() => undefined);
      return;
    }
    const p = legacyPathOf(name);
    if (p) await fs.promises.unlink(p).catch(() => undefined);
    await db().collection(LEGACY).deleteMany({ file: name });
  }

  static async usage(): Promise<{ usedBytes: number; capBytes: number }> {
    return { usedBytes: await storedBytes(), capBytes: capBytes() };
  }
}
