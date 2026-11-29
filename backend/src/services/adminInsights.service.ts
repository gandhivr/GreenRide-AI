import { Ride, RideStatus } from '../models/ride.model.js';
import { Booking, BookingStatus } from '../models/booking.model.js';
import { User, UserRole, AccountStatus } from '../models/user.model.js';
import { SOS, EmergencyStatus } from '../models/sos.model.js';
import { DriverProfile, VerificationLifecycleStatus } from '../models/driverProfile.model.js';
import { GreenPoints } from '../models/greenPoints.model.js';
import { CarbonSaving } from '../models/carbonSaving.model.js';
import { SUSTAINABILITY_CONFIG } from '../config/sustainability.js';
import { safeDisplayName } from '../utils/privacy.util.js';
import { ApiError } from '../utils/ApiError.util.js';

export const INSIGHTS_TZ = 'Asia/Kolkata';
const IST_OFFSET_MS = 330 * 60 * 1000; // Asia/Kolkata has no DST
const DAY_MS = 86_400_000;
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

export const DASHBOARD_RANGES = { '7d': 7, '30d': 30, '90d': 90 } as const;
export type DashboardRange = keyof typeof DASHBOARD_RANGES;

const round2 = (n: number | undefined) => Math.round((n || 0) * 100) / 100;
const ymd = (utcMs: number) => new Date(utcMs).toISOString().slice(0, 10);

/** UTC ms of 00:00 IST for the IST calendar day containing `now`. */
function istDayStart(now: Date): number {
  const shifted = new Date(now.getTime() + IST_OFFSET_MS);
  return Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate()) - IST_OFFSET_MS;
}

export function parseDashboardRange(raw: unknown): DashboardRange {
  if (raw === undefined) return '7d';
  if (typeof raw === 'string' && Object.prototype.hasOwnProperty.call(DASHBOARD_RANGES, raw)) {
    return raw as DashboardRange;
  }
  throw new ApiError(400, 'Invalid range. Use one of: 7d, 30d, 90d');
}

export const CARBON_FACTORS = {
  co2PerPassengerKm: SUSTAINABILITY_CONFIG.ESTIMATED_AVOIDED_COMMUTE_EMISSION_FACTOR_KG_CO2_PER_KM,
  fuelPerKm: SUSTAINABILITY_CONFIG.ESTIMATED_FUEL_SAVED_LITERS_PER_KM,
  kgPerTreeYear: SUSTAINABILITY_CONFIG.ESTIMATED_TREE_ANNUAL_SEQUESTRATION_KG_CO2,
};

export const MAX_CARBON_MONTHS = 36;
const MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;

/** Parse "YYYY-MM" into a month index (year*12 + month0). */
function monthIndex(ym: string): number {
  const m = MONTH_RE.exec(ym);
  if (!m) throw new ApiError(400, 'Invalid month format. Use YYYY-MM');
  return Number(m[1]) * 12 + (Number(m[2]) - 1);
}
const monthLabel = (idx: number) => `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, '0')}`;
/** UTC ms of 00:00 IST on the 1st of the month at `idx`. */
const monthStartMs = (idx: number) => Date.UTC(Math.floor(idx / 12), idx % 12, 1) - IST_OFFSET_MS;

export function parseCarbonMonths(fromRaw: unknown, toRaw: unknown, now: Date = new Date()): { from: number; to: number } {
  if ((fromRaw !== undefined && typeof fromRaw !== 'string') || (toRaw !== undefined && typeof toRaw !== 'string')) {
    throw new ApiError(400, 'Invalid month format. Use YYYY-MM');
  }
  const shifted = new Date(now.getTime() + IST_OFFSET_MS);
  const current = shifted.getUTCFullYear() * 12 + shifted.getUTCMonth();
  const to = toRaw === undefined ? current : monthIndex(toRaw as string);
  const from = fromRaw === undefined ? to - 11 : monthIndex(fromRaw as string);
  if (from > to) throw new ApiError(400, "'from' must not be after 'to'");
  if (to - from + 1 > MAX_CARBON_MONTHS) throw new ApiError(400, `Range may not exceed ${MAX_CARBON_MONTHS} months`);
  return { from, to };
}

export class AdminInsightsService {
  static async dashboardSummary(range: DashboardRange, now: Date = new Date()) {
    const days = DASHBOARD_RANGES[range];
    const fromMs = istDayStart(now) - (days - 1) * DAY_MS;
    const toMs = istDayStart(now) + DAY_MS; // exclusive: end of today IST
    const from = new Date(fromMs);
    const to = new Date(toMs);
    const inRange = { $gte: from, $lt: to };

    const [rideFacet, bookings, newUsers, activeSOS, pendingVerifications, carbonAgg, leaderRows] = await Promise.all([
      Ride.aggregate([
        { $match: { isDeleted: false, departureTime: inRange } },
        {
          $facet: {
            totals: [
              {
                $group: {
                  _id: null,
                  rides: { $sum: 1 },
                  completed: { $sum: { $cond: [{ $eq: ['$rideStatus', RideStatus.COMPLETED] }, 1, 0] } },
                },
              },
            ],
            perDay: [
              {
                $group: {
                  _id: { $dateToString: { format: '%Y-%m-%d', date: '$departureTime', timezone: INSIGHTS_TZ } },
                  rides: { $sum: 1 },
                  completed: { $sum: { $cond: [{ $eq: ['$rideStatus', RideStatus.COMPLETED] }, 1, 0] } },
                },
              },
            ],
            weekday: [
              { $group: { _id: { $isoDayOfWeek: { date: '$departureTime', timezone: INSIGHTS_TZ } }, rides: { $sum: 1 } } },
            ],
            mix: [
              { $lookup: { from: 'vehicles', localField: 'vehicleId', foreignField: '_id', as: 'vehicle' } },
              { $unwind: { path: '$vehicle', preserveNullAndEmptyArrays: true } },
              { $group: { _id: { $ifNull: ['$vehicle.vehicleType', 'unknown'] }, value: { $sum: 1 } } },
              { $sort: { value: -1, _id: 1 } },
            ],
          },
        },
      ]),
      Booking.countDocuments({
        createdAt: inRange,
        bookingStatus: { $in: [BookingStatus.CONFIRMED, BookingStatus.ONGOING, BookingStatus.COMPLETED] },
      }),
      User.countDocuments({ createdAt: inRange, role: { $ne: UserRole.ADMIN } }),
      SOS.countDocuments({ emergencyStatus: { $in: [EmergencyStatus.TRIGGERED, EmergencyStatus.ACKNOWLEDGED] } }),
      DriverProfile.countDocuments({
        verificationStatus: { $in: [VerificationLifecycleStatus.MANUAL_REVIEW, VerificationLifecycleStatus.UNDER_REVIEW] },
        revokedAt: null,
      }),
      CarbonSaving.aggregate([
        { $match: { createdAt: inRange } },
        { $group: { _id: null, co2: { $sum: '$carbonSaved' }, fuel: { $sum: '$fuelSaved' } } },
      ]),
      GreenPoints.aggregate([
        { $match: { createdAt: inRange, earnedPoints: { $gt: 0 } } },
        { $group: { _id: '$userId', points: { $sum: '$earnedPoints' } } },
        { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'user' } },
        { $unwind: '$user' },
        { $match: { 'user.accountStatus': AccountStatus.ACTIVE, 'user.role': { $ne: UserRole.ADMIN } } },
        { $sort: { points: -1, _id: 1 } },
        { $limit: 10 },
        { $project: { points: 1, fullName: '$user.fullName', role: '$user.role' } },
      ]),
    ]);

    const facet = rideFacet[0] ?? {};
    const totals = facet.totals?.[0] ?? { rides: 0, completed: 0 };

    const perDayMap = new Map<string, { rides: number; completed: number }>(
      (facet.perDay ?? []).map((r: any) => [r._id as string, { rides: r.rides, completed: r.completed }])
    );
    const ridesPerDay = Array.from({ length: days }, (_, i) => {
      const date = ymd(fromMs + IST_OFFSET_MS + i * DAY_MS);
      const hit = perDayMap.get(date);
      return { date, rides: hit?.rides ?? 0, completed: hit?.completed ?? 0 };
    });

    const weekdayMap = new Map<number, number>((facet.weekday ?? []).map((r: any) => [r._id as number, r.rides]));
    const ridesByWeekday = WEEKDAYS.map((d, i) => ({ d, rides: weekdayMap.get(i + 1) ?? 0 }));

    const rideMix = (facet.mix ?? []).map((r: any) => ({ name: String(r._id), value: r.value }));

    const leaders = leaderRows.map((row: any, i: number) => ({
      rank: i + 1,
      displayName: safeDisplayName(row.fullName),
      points: row.points,
      role: String(row.role || 'student').toLowerCase(),
    }));

    return {
      range: { from: from.toISOString(), to: to.toISOString(), tz: INSIGHTS_TZ },
      kpis: {
        rides: totals.rides,
        completed: totals.completed,
        bookings,
        newUsers,
        activeSOS,
        pendingVerifications,
        co2Kg: round2(carbonAgg[0]?.co2),
        fuelL: round2(carbonAgg[0]?.fuel),
      },
      ridesPerDay,
      ridesByWeekday,
      rideMix,
      leaders,
    };
  }

  static async carbonMonthly(fromRaw: unknown, toRaw: unknown, now: Date = new Date()) {
    const { from, to } = parseCarbonMonths(fromRaw, toRaw, now);
    const match = { createdAt: { $gte: new Date(monthStartMs(from)), $lt: new Date(monthStartMs(to + 1)) } };

    const [perMonth, totalRows] = await Promise.all([
      CarbonSaving.aggregate([
        { $match: match },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m', date: '$createdAt', timezone: INSIGHTS_TZ } },
            co2Kg: { $sum: '$carbonSaved' },
            fuelL: { $sum: '$fuelSaved' },
            passengerTrips: { $sum: 1 },
            rides: { $addToSet: '$rideId' },
            riders: { $addToSet: '$userId' },
          },
        },
        {
          $project: {
            co2Kg: 1,
            fuelL: 1,
            passengerTrips: 1,
            rides: { $size: '$rides' },
            uniqueRiders: { $size: '$riders' },
          },
        },
      ]),
      CarbonSaving.aggregate([
        { $match: match },
        {
          $group: {
            _id: null,
            co2Kg: { $sum: '$carbonSaved' },
            fuelL: { $sum: '$fuelSaved' },
            passengerTrips: { $sum: 1 },
            rides: { $addToSet: '$rideId' },
            riders: { $addToSet: '$userId' },
          },
        },
        {
          $project: {
            co2Kg: 1,
            fuelL: 1,
            passengerTrips: 1,
            rides: { $size: '$rides' },
            uniqueRiders: { $size: '$riders' },
          },
        },
      ]),
    ]);

    const byMonth = new Map<string, any>(perMonth.map((r: any) => [r._id as string, r]));
    const kgPerTree = CARBON_FACTORS.kgPerTreeYear;
    const shape = (r: any) => ({
      co2Kg: round2(r?.co2Kg),
      fuelL: round2(r?.fuelL),
      treeYears: round2((r?.co2Kg || 0) / kgPerTree),
      rides: r?.rides ?? 0,
      passengerTrips: r?.passengerTrips ?? 0,
      uniqueRiders: r?.uniqueRiders ?? 0,
    });

    const months = [];
    for (let idx = from; idx <= to; idx++) {
      const month = monthLabel(idx);
      months.push({ month, ...shape(byMonth.get(month)) });
    }

    return {
      months,
      totals: shape(totalRows[0]),
      factors: CARBON_FACTORS,
      disclaimer: SUSTAINABILITY_CONFIG.MODEL_DISCLAIMER,
    };
  }
}
