import { Request, Response } from 'express';
import path from 'path';
import fs from 'fs';
import { catchAsync } from '../utils/catchAsync.util.js';
import { ApiError } from '../utils/ApiError.util.js';
import mongoose from 'mongoose';
import { UserRole, AdminRole } from '../models/user.model.js';
import { AuditLog } from '../models/auditLog.model.js';
import { AdminService } from '../services/admin.service.js';
import { effectiveAdminRole } from '../utils/adminRole.util.js';
import { findUserDocument } from '../utils/documentFile.util.js';

const VIEW_AUDIT_WINDOW_MS = 10 * 60 * 1000;

export class DocumentController {
  /**
   * GET /api/documents/serve?file=<filename>
   * Owners read their own files. System / verification admins read a file only when it belongs to
   * the `subject` user, and every such view is audited (deduplicated per 10 minutes).
   */
  static serveDocument = catchAsync(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new ApiError(401, 'Authentication is required');
    }

    const rawFileParam = req.query.file as string | undefined;
    if (!rawFileParam || typeof rawFileParam !== 'string') {
      throw new ApiError(400, 'Document filename parameter is required');
    }

    // Sanitize filename to prevent path traversal
    const fileName = path.basename(rawFileParam);
    if (!fileName || fileName.includes('..') || fileName.includes('/') || fileName.includes('\\')) {
      throw new ApiError(400, 'Invalid document identifier');
    }

    // Permission first: a missing file and an unauthorized one are indistinguishable (identical 404).
    const notFound = () => new ApiError(404, 'Document not found');
    const userId = req.user._id;
    let auditSubject: string | null = null;
    let auditKind = '';

    const ownDoc = await findUserDocument(userId, fileName);
    if (ownDoc) {
      // Owners always keep access to their own files.
    } else if (req.user.role === UserRole.ADMIN) {
      const adminRole = effectiveAdminRole(req.user);
      const subject = typeof req.query.subject === 'string' ? req.query.subject : '';
      if (
        (adminRole !== AdminRole.SYSTEM_ADMIN && adminRole !== AdminRole.VERIFICATION_REVIEWER) ||
        !mongoose.isValidObjectId(subject)
      ) {
        throw notFound();
      }
      const doc = await findUserDocument(subject, fileName);
      if (!doc) throw notFound();
      auditSubject = subject;
      auditKind = doc.kind;
    } else {
      throw notFound();
    }

    // Check private_uploads directory first, then fallback to uploads directory for legacy files
    let targetPath = path.join(process.cwd(), 'private_uploads', fileName);
    if (!fs.existsSync(targetPath)) {
      const legacyPath = path.join(process.cwd(), 'uploads', fileName);
      if (!fs.existsSync(legacyPath)) throw notFound();
      targetPath = legacyPath;
    }

    // Only the explicit full-size view is audited; thumbnails/previews omit `audit=1`.
    if (auditSubject && req.query.audit === '1') {
      const recent = await AuditLog.exists({
        adminId: userId,
        action: 'DOCUMENT_VIEWED',
        targetId: auditSubject,
        'metadata.file': fileName,
        createdAt: { $gte: new Date(Date.now() - VIEW_AUDIT_WINDOW_MS) },
      });
      if (!recent) {
        await AdminService.logAction({
          adminId: userId.toString(),
          action: 'DOCUMENT_VIEWED',
          targetType: 'USER',
          targetId: auditSubject,
          metadata: { file: fileName, kind: auditKind },
          ipAddress: req.ip,
        });
      }
    }

    const ext = path.extname(fileName).toLowerCase();
    const mimeTypes: Record<string, string> = {
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.webp': 'image/webp',
      '.pdf': 'application/pdf',
    };

    const contentType = mimeTypes[ext] || 'application/octet-stream';

    res.setHeader('Content-Type', contentType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Pragma', 'no-cache');

    const stream = fs.createReadStream(targetPath);
    stream.on('error', () => {
      if (!res.headersSent) {
        res.removeHeader('Content-Type');
        res.status(404).json({ success: false, message: 'Document not found' });
      }
      stream.destroy();
      if (res.headersSent && !res.writableEnded) res.destroy();
    });
    stream.pipe(res);
  });
}
