import mongoose from 'mongoose';
import { withDocumentState } from './documentStore.service.js';
import { DriverProfile, VerificationLifecycleStatus as S } from '../models/driverProfile.model.js';
import { Vehicle } from '../models/vehicle.model.js';
import { User } from '../models/user.model.js';
import { AuditLog } from '../models/auditLog.model.js';
import { ApiError } from '../utils/ApiError.util.js';
import { documentsForUser } from '../utils/documentFile.util.js';
import { canViewDocuments, redactProfileDocs, redactVehicleDocs } from '../utils/adminRole.util.js';

export const DRIVER_DIRECTORY_STATUSES = ['pending_documents', 'in_review', 'verified', 'rejected', 'revoked'] as const;
export type DriverDirectoryStatus = (typeof DRIVER_DIRECTORY_STATUSES)[number];

const SAFE_USER_FIELDS = 'fullName email phone profileImage role accountStatus enrollmentNumber universityName createdAt';
const MAX_LIMIT = 100;
const MAX_Q_MATCHES = 1000;
const NOT_REVOKED = { revokedAt: null };

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function statusFilter(status: DriverDirectoryStatus): Record<string, unknown> {
  switch (status) {
    case 'pending_documents':
      return { verificationStatus: { $in: [S.PENDING_DOCUMENTS, S.OCR_PROCESSING, S.DETAILS_CONFIRMATION] }, ...NOT_REVOKED };
    case 'in_review':
      return { verificationStatus: { $in: [S.MANUAL_REVIEW, S.UNDER_REVIEW] }, ...NOT_REVOKED };
    case 'verified':
      return { verificationStatus: S.VERIFIED };
    case 'rejected':
      return {
        verificationStatus: { $in: [S.REJECTED, S.LICENSE_EXPIRED, S.STUDENT_VERIFICATION_FAILED, S.DOCUMENT_VERIFICATION_FAILED] },
        ...NOT_REVOKED,
      };
    case 'revoked':
      return { revokedAt: { $ne: null }, verificationStatus: { $ne: S.VERIFIED } };
  }
}

export class AdminDriversService {
  static async listDrivers(params: { status?: string; q?: string; page?: unknown; limit?: unknown }, viewerRole?: string) {
    const withDocs = canViewDocuments(viewerRole);
    const { status } = params;
    if (status !== undefined && status !== '' && !DRIVER_DIRECTORY_STATUSES.includes(status as DriverDirectoryStatus)) {
      throw new ApiError(400, `status must be one of: ${DRIVER_DIRECTORY_STATUSES.join(', ')}`);
    }

    const page = Math.max(1, Math.min(100000, Math.floor(Number(params.page)) || 1));
    const limit = Math.max(1, Math.min(MAX_LIMIT, Math.floor(Number(params.limit)) || 25));

    const filter: Record<string, any> = status ? statusFilter(status as DriverDirectoryStatus) : {};

    const q = typeof params.q === 'string' ? params.q.trim().slice(0, 100) : '';
    if (q) {
      const rx = new RegExp(escapeRegex(q), 'i');
      const [users, vehicles] = await Promise.all([
        User.find({ $or: [{ fullName: rx }, { email: rx }] }).select('_id').limit(MAX_Q_MATCHES).lean(),
        Vehicle.find({ registrationNumber: rx }).select('userId').limit(MAX_Q_MATCHES).lean(),
      ]);
      const userIds = [...users.map((u) => u._id), ...vehicles.map((v) => v.userId)];
      filter.$and = [
        { $or: [{ userId: { $in: userIds } }, { studentId: rx }, { drivingLicenseNumber: rx }] },
      ];
    }

    const [total, profiles] = await Promise.all([
      DriverProfile.countDocuments(filter),
      DriverProfile.find(filter)
        .sort({ updatedAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('userId', SAFE_USER_FIELDS)
        .lean(),
    ]);

    const vehicles = await Vehicle.find({ driverProfileId: { $in: profiles.map((p) => p._id) } })
      .sort({ createdAt: 1 })
      .lean();
    const vehicleByProfile = new Map<string, any>();
    for (const v of vehicles) {
      const key = v.driverProfileId.toString();
      if (!vehicleByProfile.has(key)) vehicleByProfile.set(key, v);
    }

    const drivers = profiles.map((p: any) => {
      const { userId: user, ...driverProfile } = p;
      return {
        driverProfile: { ...(withDocs ? driverProfile : redactProfileDocs(driverProfile)), userId: user?._id ?? null },
        user: user ?? null,
        vehicle: (withDocs ? vehicleByProfile.get(p._id.toString()) : redactVehicleDocs(vehicleByProfile.get(p._id.toString()))) ?? null,
      };
    });

    return { drivers, page, limit, total, pages: Math.ceil(total / limit) };
  }

  static async getDriverDetail(userId: string, viewerRole?: string): Promise<Record<string, any>> {
    const withDocs = canViewDocuments(viewerRole);
    if (!mongoose.isValidObjectId(userId)) throw new ApiError(404, 'Driver not found');
    const [driverProfile, user] = await Promise.all([
      DriverProfile.findOne({ userId }).lean(),
      User.findById(userId).select(SAFE_USER_FIELDS).lean(),
    ]);
    if (!driverProfile || !user) throw new ApiError(404, 'Driver not found');

    const [vehicles, documents, history] = await Promise.all([
      Vehicle.find({ userId }).sort({ createdAt: 1 }).lean(),
      withDocs ? documentsForUser(userId).then(withDocumentState) : Promise.resolve([]),
      AuditLog.find({ targetId: userId, $or: [{ targetType: 'DRIVER' }, { action: 'DOCUMENT_VIEWED' }] })
        .sort({ createdAt: -1 })
        .limit(50)
        .populate('adminId', 'fullName')
        .lean(),
    ]);

    return {
      driverProfile: withDocs ? driverProfile : redactProfileDocs(driverProfile),
      user,
      vehicles: withDocs ? vehicles : vehicles.map((v) => redactVehicleDocs(v)),
      documents,
      history,
    };
  }
}
