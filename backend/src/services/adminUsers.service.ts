import mongoose from 'mongoose';
import { withDocumentState } from './documentStore.service.js';
import { User, UserRole, AccountStatus } from '../models/user.model.js';
import { DriverProfile } from '../models/driverProfile.model.js';
import { Vehicle } from '../models/vehicle.model.js';
import { Booking } from '../models/booking.model.js';
import { Ride } from '../models/ride.model.js';
import { SOS } from '../models/sos.model.js';
import { AuditLog } from '../models/auditLog.model.js';
import { ApiError } from '../utils/ApiError.util.js';
import { effectiveAdminRole, canViewDocuments, redactProfileDocs, redactVehicleDocs } from '../utils/adminRole.util.js';
import { documentsForUser } from '../utils/documentFile.util.js';

// Explicit allow-list: never password, otp*, refreshToken, mfaSecret, recovery codes or tokens.
const SAFE_USER_FIELDS =
  'fullName email phone profileImage role adminRole accountStatus isVerified mfaEnabled approvalStatus ' +
  'onboardingCompleted enrollmentNumber universityName createdAt updatedAt ' +
  'affiliation.status affiliation.instituteCode affiliation.campusIds affiliation.source affiliation.reason affiliation.at affiliation.requested';
const MAX_LIMIT = 100;

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export class AdminUsersService {
  static async listUsers(params: { q?: string; role?: string; status?: string; page?: unknown; limit?: unknown }) {
    const { role, status } = params;
    if (role && !Object.values(UserRole).includes(role as UserRole)) {
      throw new ApiError(400, `role must be one of: ${Object.values(UserRole).join(', ')}`);
    }
    if (status && !Object.values(AccountStatus).includes(status as AccountStatus)) {
      throw new ApiError(400, `status must be one of: ${Object.values(AccountStatus).join(', ')}`);
    }

    const page = Math.max(1, Math.min(100000, Math.floor(Number(params.page)) || 1));
    const limit = Math.max(1, Math.min(MAX_LIMIT, Math.floor(Number(params.limit)) || 25));

    const filter: Record<string, any> = {};
    if (role) filter.role = role;
    if (status) filter.accountStatus = status;

    const q = typeof params.q === 'string' ? params.q.trim().slice(0, 100) : '';
    if (q) {
      const rx = new RegExp(escapeRegex(q), 'i');
      const or: Record<string, any>[] = [{ fullName: rx }, { email: rx }, { enrollmentNumber: rx }];
      if (/^[0-9a-fA-F]{24}$/.test(q)) or.push({ _id: new mongoose.Types.ObjectId(q) });
      filter.$or = or;
    }

    const [total, users] = await Promise.all([
      User.countDocuments(filter),
      User.find(filter)
        .select(SAFE_USER_FIELDS)
        .sort({ _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
    ]);

    return { users, page, limit, total, pages: Math.ceil(total / limit) };
  }

  static async getUserDetail(userId: string, viewerRole?: string): Promise<Record<string, any>> {
    const withDocs = canViewDocuments(viewerRole);
    if (!mongoose.isValidObjectId(userId)) throw new ApiError(404, 'User not found');
    const user = await User.findById(userId).select(SAFE_USER_FIELDS).lean();
    if (!user) throw new ApiError(404, 'User not found');

    const [
      driverProfile, vehicles, documents,
      bookings, ridesOffered, sos,
      recentBookings, recentRidesOffered, recentSos, auditTrail,
    ] = await Promise.all([
      DriverProfile.findOne({ userId }).lean(),
      Vehicle.find({ userId }).sort({ createdAt: 1 }).lean(),
      withDocs ? documentsForUser(userId).then(withDocumentState) : Promise.resolve([]),
      Booking.countDocuments({ passengerId: userId }),
      Ride.countDocuments({ driverId: userId, isDeleted: false }),
      SOS.countDocuments({ userId }),
      Booking.find({ passengerId: userId })
        .select('rideId driverId bookingStatus seatsBooked bookingTime createdAt')
        .sort({ createdAt: -1 }).limit(10).lean(),
      Ride.find({ driverId: userId, isDeleted: false })
        .select('source.address destination.address departureTime rideStatus availableSeats bookedSeats createdAt')
        .sort({ createdAt: -1 }).limit(10).lean(),
      SOS.find({ userId })
        .select('rideId actorRole emergencyType emergencyMessage emergencyStatus createdAt')
        .sort({ createdAt: -1 }).limit(5).lean(),
      AuditLog.find({ targetId: userId })
        .sort({ createdAt: -1 }).limit(20)
        .populate('adminId', 'fullName')
        .lean(),
    ]);

    // Review #15: SOS entries and ride addresses (a pickup or a drop-off is often a home) are for
    // Safety/System only. Other roles get the counts, and each ride is marked as hidden.
    const safetyView = viewerRole === 'safety_operator' || viewerRole === 'system_admin';
    const HIDDEN = { address: 'Hidden (Safety Operators and System Admins only)' };
    const ridesForViewer = safetyView
      ? recentRidesOffered
      : recentRidesOffered.map((r: any) => ({ ...r, source: HIDDEN, destination: HIDDEN, addressesHidden: true }));
    const sosForViewer = safetyView ? recentSos : [];
    return {
      user,
      effectiveAdminRole: effectiveAdminRole(user) ?? null,
      driverProfile: (withDocs ? driverProfile : redactProfileDocs(driverProfile)) ?? null,
      vehicles: withDocs ? vehicles : vehicles.map((v) => redactVehicleDocs(v)),
      documents,
      stats: { bookings, ridesOffered, sos },
      recentBookings,
      recentRidesOffered: ridesForViewer,
      recentSos: sosForViewer,
      auditTrail,
    };
  }
}
