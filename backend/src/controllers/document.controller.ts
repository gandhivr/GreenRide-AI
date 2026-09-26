import { Request, Response } from 'express';
import path from 'path';
import fs from 'fs';
import { catchAsync } from '../utils/catchAsync.util.js';
import { ApiError } from '../utils/ApiError.util.js';
import { UserRole } from '../models/user.model.js';
import { DriverProfile } from '../models/driverProfile.model.js';
import { Vehicle } from '../models/vehicle.model.js';
import { User } from '../models/user.model.js';

export class DocumentController {
  /**
   * GET /api/documents/serve?file=<filename>
   * Protected document retrieval requiring authentication and owner/admin authorization.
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

    // Check private_uploads directory first, then fallback to uploads directory for legacy files
    let targetPath = path.join(process.cwd(), 'private_uploads', fileName);
    if (!fs.existsSync(targetPath)) {
      const legacyPath = path.join(process.cwd(), 'uploads', fileName);
      if (fs.existsSync(legacyPath)) {
        targetPath = legacyPath;
      } else {
        throw new ApiError(404, 'Document not found');
      }
    }

    // Authorization check
    let authorized = false;

    // 1. Admin users can access all documents
    if (req.user.role === UserRole.ADMIN) {
      authorized = true;
    } else {
      const userId = req.user._id;

      // 2. Owner check in DriverProfile
      const driverProfile = await DriverProfile.findOne({ userId });
      if (driverProfile) {
        const dpFields = [
          driverProfile.licensePhotoFront,
          driverProfile.licensePhotoBack,
          driverProfile.studentIdCardFront,
          driverProfile.studentIdCardBack,
        ];
        if (dpFields.some((field) => field && field.includes(fileName))) {
          authorized = true;
        }
      }

      // 3. Owner check in Vehicle
      if (!authorized) {
        const vehicle = await Vehicle.findOne({ userId });
        if (vehicle) {
          const vFields = [
            vehicle.rcDocumentFront,
            vehicle.rcDocumentBack,
            vehicle.vehiclePhoto,
            vehicle.insuranceDocument,
          ];
          if (vFields.some((field) => field && field.includes(fileName))) {
            authorized = true;
          }
        }
      }

      // 4. Owner check in User profile
      if (!authorized) {
        const user = await User.findById(userId);
        if (user) {
          const uFields = [user.idCardFront, user.idCardBack, user.profileImage];
          if (uFields.some((field) => field && field.includes(fileName))) {
            authorized = true;
          }
        }
      }
    }

    if (!authorized) {
      // Return 404 disguised error to prevent document existence enumeration
      throw new ApiError(404, 'Document not found');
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
    res.setHeader('Cache-Control', 'private, max-age=3600');

    const stream = fs.createReadStream(targetPath);
    stream.pipe(res);
  });
}
