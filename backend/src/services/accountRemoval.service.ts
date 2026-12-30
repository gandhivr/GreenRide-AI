/**
 * Removing accounts together with everything that belongs to them. Shared by the local dev-database
 * cleanup (scripts/cleanup-dev-test-data.ts) and the admin's demo-account removal
 * (demoAccounts.service.ts). Callers decide WHICH accounts are candidates; this file decides which of
 * those can go without touching anybody else's history, and what goes with them.
 *
 * planAccountRemoval only reads. AuditLog is never touched.
 */
import mongoose from 'mongoose';
import { User } from '../models/user.model.js';
import { Ride } from '../models/ride.model.js';
import { Booking } from '../models/booking.model.js';
import { RideRequest } from '../models/rideRequest.model.js';
import { Chat } from '../models/chat.model.js';
import { SOS } from '../models/sos.model.js';
import { RatingReview } from '../models/ratingReview.model.js';
import { CarbonSaving } from '../models/carbonSaving.model.js';
import { Notification } from '../models/notification.model.js';
import { GreenPoints, GreenPointsBalance } from '../models/greenPoints.model.js';
import { DriverProfile } from '../models/driverProfile.model.js';
import { Vehicle } from '../models/vehicle.model.js';
import { StudentProfile } from '../models/studentProfile.model.js';
import { SavedRoute } from '../models/savedRoute.model.js';
import { RideAlert } from '../models/rideAlert.model.js';
import { RecurringTemplate } from '../models/recurringTemplate.model.js';
import { CommuteSession } from '../models/commuteSession.model.js';
import { SupportCase } from '../models/supportCase.model.js';
import { Announcement } from '../models/announcement.model.js';
import { Community } from '../models/community.model.js';
import { Achievement } from '../models/achievement.model.js';

type Id = mongoose.Types.ObjectId;

interface Spec {
  model: any;
  /** user-reference fields */
  userFields?: string[];
  /** ride-reference fields */
  rideField?: string;
}

// Per-user and per-ride cascade definitions (field names verified against src/models).
export const ACCOUNT_CASCADE: Spec[] = [
  { model: Booking, rideField: 'rideId', userFields: ['passengerId'] },
  { model: RideRequest, rideField: 'rideId', userFields: ['passengerId'] },
  { model: Chat, rideField: 'rideId', userFields: ['sender'] },
  { model: SOS, rideField: 'rideId', userFields: ['userId'] },
  { model: RatingReview, rideField: 'rideId', userFields: ['passengerId', 'driverId'] },
  { model: CarbonSaving, rideField: 'rideId', userFields: ['userId'] },
  { model: CommuteSession, userFields: ['driverId'] },
  { model: Notification, userFields: ['userId'] },
  { model: GreenPoints, userFields: ['userId'] },
  { model: GreenPointsBalance, userFields: ['userId'] },
  { model: DriverProfile, userFields: ['userId'] },
  { model: Vehicle, userFields: ['userId'] },
  { model: StudentProfile, userFields: ['userId'] },
  { model: SavedRoute, userFields: ['userId'] },
  { model: RideAlert, userFields: ['passengerId'] },
  { model: RecurringTemplate, userFields: ['driverId'] },
  { model: SupportCase, userFields: ['reporterId'] },
  { model: Announcement, userFields: ['authorId'] },
];

// Rows by OTHER users on a candidate driver's rides (and a candidate passenger's bookings on other
// rides) would be deleted by the cascade, so the candidate is held back instead.
const ON_RIDE: Array<{ model: any; label: string; userFields: string[] }> = [
  { model: Booking, label: 'booking', userFields: ['passengerId'] },
  { model: RideRequest, label: 'ride request', userFields: ['passengerId'] },
  { model: Chat, label: 'chat message', userFields: ['sender', 'receiver'] },
  { model: SOS, label: 'SOS record', userFields: ['userId'] },
  { model: RatingReview, label: 'rating/review', userFields: ['passengerId'] },
  { model: CarbonSaving, label: 'carbon saving', userFields: ['userId'] },
];

export const collectionOf = (model: any): string => model.collection.name;

export interface RemovalCandidate {
  _id: unknown;
  email: string;
  role?: string;
  [key: string]: unknown;
}

export interface RemovalPlan<T extends RemovalCandidate = RemovalCandidate> {
  /** Accounts that can be removed. */
  matched: T[];
  /** Candidates that stay because somebody else's history depends on them. */
  held: Array<{ user: T; reason: string }>;
  matchedIds: Id[];
  rideIds: Id[];
  /** Record ids per collection; the users collection is the last entry. */
  collections: Map<string, { model: any; ids: Id[] }>;
  communityMembers: number;
  achievementUnlocks: number;
}

export async function planAccountRemoval<T extends RemovalCandidate>(candidates: T[]): Promise<RemovalPlan<T>> {
  // Matched set, shrunk to a fixpoint: an account that other people's data still depends on is held back.
  const matched = new Map<string, T>(candidates.map((u) => [String(u._id), u]));
  const held: RemovalPlan<T>['held'] = [];
  const hold = (id: string, reason: string) => {
    const user = matched.get(id);
    if (!user) return false;
    matched.delete(id);
    held.push({ user, reason });
    return true;
  };
  for (;;) {
    let changed = false;
    const ids = [...matched.keys()].map((id) => new mongoose.Types.ObjectId(id));
    if (!ids.length) break;
    // (a) candidate passenger with ANY booking on a ride whose driver is not going too
    const theirs = (await Booking.find({ passengerId: { $in: ids } }, { passengerId: 1, rideId: 1, bookingStatus: 1 }).lean()) as any[];
    if (theirs.length) {
      const rides = (await Ride.find({ _id: { $in: theirs.map((b) => b.rideId) } }, { driverId: 1 }).lean()) as any[];
      const driverOf = new Map(rides.map((r) => [String(r._id), String(r.driverId)]));
      for (const b of theirs) {
        const drv = driverOf.get(String(b.rideId));
        if (drv && !matched.has(drv)) {
          changed = hold(String(b.passengerId), `has a ${b.bookingStatus ?? 'unknown-status'} booking on a ride that is not being deleted`) || changed;
        }
      }
    }
    // (b) candidate driver whose rides carry rows from somebody who stays
    const theirRides = (await Ride.find({ driverId: { $in: ids } }, { driverId: 1 }).lean()) as any[];
    if (theirRides.length) {
      const driverOf = new Map(theirRides.map((r) => [String(r._id), String(r.driverId)]));
      const rideIdList = theirRides.map((r) => r._id);
      for (const spec of ON_RIDE) {
        const projection: Record<string, 1> = { rideId: 1 };
        for (const f of spec.userFields) projection[f] = 1;
        const rows = (await spec.model.find({ rideId: { $in: rideIdList } }, projection).lean()) as any[];
        for (const row of rows) {
          const foreign = spec.userFields.some((f) => row[f] && !matched.has(String(row[f])));
          if (foreign) {
            changed = hold(driverOf.get(String(row.rideId))!, `has a ride with a ${spec.label} from a user that is not being deleted`) || changed;
          }
        }
      }
    }
    if (!changed) break; // every round that changes something shrinks `matched`, so this always ends
  }

  const matchedIds: Id[] = [...matched.keys()].map((id) => new mongoose.Types.ObjectId(id));
  const idsOf = async (model: any, filter: any): Promise<Id[]> => ((await model.find(filter, { _id: 1 }).lean()) as any[]).map((d) => d._id);

  const collections: RemovalPlan['collections'] = new Map();
  const rideIds = matchedIds.length ? await idsOf(Ride, { driverId: { $in: matchedIds } }) : [];
  collections.set(collectionOf(Ride), { model: Ride, ids: rideIds });
  for (const spec of ACCOUNT_CASCADE) {
    const or: any[] = [];
    if (spec.rideField && rideIds.length) or.push({ [spec.rideField]: { $in: rideIds } });
    for (const f of spec.userFields || []) if (matchedIds.length) or.push({ [f]: { $in: matchedIds } });
    collections.set(collectionOf(spec.model), { model: spec.model, ids: or.length ? await idsOf(spec.model, { $or: or }) : [] });
  }
  collections.set(collectionOf(User), { model: User, ids: matchedIds });
  const pullCount = async (model: any, field: string) => (matchedIds.length ? model.countDocuments({ [field]: { $in: matchedIds } }) : 0);

  return {
    matched: [...matched.values()],
    held,
    matchedIds,
    rideIds,
    collections,
    communityMembers: await pullCount(Community, 'members'),
    achievementUnlocks: await pullCount(Achievement, 'unlockedUsers'),
  };
}

export async function deleteRecords(entry: { model: any; ids: Id[] }): Promise<void> {
  if (entry.ids.length) await entry.model.deleteMany({ _id: { $in: entry.ids } });
}

/** Deletes what the plan lists: what depends on the accounts first, the accounts themselves last. */
export async function applyAccountRemoval(plan: RemovalPlan<any>): Promise<void> {
  const { matchedIds, rideIds } = plan;
  if (matchedIds.length) {
    await Community.updateMany({ members: { $in: matchedIds } }, { $pull: { members: { $in: matchedIds } } } as any);
    await Achievement.updateMany({ unlockedUsers: { $in: matchedIds } }, { $pull: { unlockedUsers: { $in: matchedIds } } } as any);
    // Somebody else's open request must not keep pointing at a driver or ride that is gone.
    await RideRequest.updateMany({ eligibleDrivers: { $in: matchedIds } }, { $pull: { eligibleDrivers: { $in: matchedIds } } } as any);
    if (rideIds.length) {
      await RideRequest.updateMany({ candidateRides: { $in: rideIds } }, { $pull: { candidateRides: { $in: rideIds } } } as any);
    }
  }
  const users = collectionOf(User);
  for (const [name, entry] of plan.collections) if (name !== users) await deleteRecords(entry);
  await deleteRecords(plan.collections.get(users)!);
}
