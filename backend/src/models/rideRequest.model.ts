import mongoose, { Schema, Document } from 'mongoose';
import { IGeoPoint, IRideLocation } from './ride.model.js';

/**
 * RequestStatus Enum
 */
export enum RequestStatus {
  PENDING = 'pending',
  BROADCASTING = 'broadcasting',
  ACCEPTED = 'accepted',
  REJECTED = 'rejected',
  CANCELLED = 'cancelled',
  EXPIRED = 'expired',
}

/**
 * IRideRequest Interface
 * Join request submitted by a passenger for a ride, including AI score and queueing.
 */
export interface IRideRequest extends Document {
  rideId?: mongoose.Types.ObjectId;
  driverId?: mongoose.Types.ObjectId;
  passengerId: mongoose.Types.ObjectId;
  requestStatus: RequestStatus;
  pickupPoint: IRideLocation;
  dropPoint: IRideLocation;
  seatsRequested: number;
  aiMatchScore: number;
  queuePosition: number;
  eligibleDrivers?: mongoose.Types.ObjectId[];
  candidateRides?: mongoose.Types.ObjectId[];
  pickupDistance?: number;
  estimatedJourneyDistance?: number;
  rejectedDrivers: mongoose.Types.ObjectId[];
  acceptedAt?: Date;
  expiresAt?: Date;
  requestTime: Date;
  /** Broadcast: when the student wants to travel. Missing on older documents. */
  departureTime?: Date;
  // ---- M6 live commute (all optional: older documents are unchanged) ----
  /** direct = on one ride; broadcast = legacy; live = Ride now. Missing on old documents. */
  mode?: 'direct' | 'broadcast' | 'live';
  direction?: 'to_campus' | 'from_campus';
  campusId?: string;
  gateId?: string;
  pickupRef?: string;
  clientRequestId?: string;
  dispatchRound?: number;
  dispatchVersion?: number;
  /** Drivers passing every hard gate at the latest dispatch (a count, never who). */
  eligibleCount?: number;
  eligibleComputedAt?: Date;
  rounds?: ILiveRound[];
  offers?: ILiveOffer[];
  closeReason?: 'accepted' | 'passenger_cancelled' | 'no_match' | 'expired' | 'no_eligible_drivers' | 'migrated_stale';
  closedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface ILiveRound {
  round: number;
  eligibleCount: number;
  contactedDriverCount: number;
  offerIds: mongoose.Types.ObjectId[];
  startedAt: Date;
}

export type LiveOfferStatus = 'offered' | 'accepted' | 'declined' | 'expired' | 'withdrawn';

export interface ILiveOffer {
  _id: mongoose.Types.ObjectId;
  driverId: mongoose.Types.ObjectId;
  sessionId: mongoose.Types.ObjectId;
  rideId: mongoose.Types.ObjectId;
  round: number;
  rank: number;
  status: LiveOfferStatus;
  offeredAt: Date;
  expiresAt: Date;
  respondedAt?: Date;
  withdrawReason?: 'taken' | 'cancelled' | 'expired' | 'seat_full' | 'driver_offline';
  metrics: { pickupOffsetM: number; dropOffsetM: number; detourM: number; detourMin: number; pickupEtaMin: number };
}

const geoPointSchema = new Schema<IGeoPoint>(
  {
    type: { type: String, enum: ['Point'], default: 'Point', required: true },
    coordinates: { type: [Number], required: true },
  },
  { _id: false }
);

const locationSchema = new Schema<IRideLocation>(
  {
    address: { type: String, required: true, trim: true },
    location: { type: geoPointSchema, required: true },
  },
  { _id: false }
);

const rideRequestSchema: Schema<IRideRequest> = new Schema(
  {
    rideId: {
      type: Schema.Types.ObjectId,
      ref: 'Ride',
      required: false,
      index: true,
    },
    driverId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: false,
      index: true,
    },
    eligibleDrivers: [
      {
        type: Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    candidateRides: [
      {
        type: Schema.Types.ObjectId,
        ref: 'Ride',
      },
    ],
    pickupDistance: {
      type: Number,
      default: 0,
    },
    estimatedJourneyDistance: {
      type: Number,
      default: 0,
    },
    passengerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Passenger User ID is required'],
      index: true,
    },
    requestStatus: {
      type: String,
      enum: Object.values(RequestStatus),
      default: RequestStatus.PENDING,
      index: true,
    },
    pickupPoint: {
      type: locationSchema,
      required: true,
    },
    dropPoint: {
      type: locationSchema,
      required: true,
    },
    seatsRequested: {
      type: Number,
      default: 1,
      min: 1,
    },
    aiMatchScore: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
    queuePosition: {
      type: Number,
      default: 1,
    },
    rejectedDrivers: [
      {
        type: Schema.Types.ObjectId,
        ref: 'DriverProfile',
      },
    ],
    acceptedAt: {
      type: Date,
    },
    expiresAt: {
      type: Date,
    },
    requestTime: {
      type: Date,
      default: Date.now,
    },
    departureTime: {
      type: Date,
    },
    // ---- M6 live commute ----
    mode: { type: String, enum: ['direct', 'broadcast', 'live'] },
    direction: { type: String, enum: ['to_campus', 'from_campus'] },
    campusId: { type: String },
    gateId: { type: String },
    pickupRef: { type: String, maxlength: 64 },
    clientRequestId: { type: String, maxlength: 80 },
    dispatchRound: { type: Number, default: undefined },
    dispatchVersion: { type: Number, default: undefined },
    eligibleCount: { type: Number },
    eligibleComputedAt: { type: Date },
    rounds: {
      type: [
        new Schema<ILiveRound>(
          {
            round: { type: Number, required: true },
            eligibleCount: { type: Number, required: true },
            contactedDriverCount: { type: Number, required: true },
            offerIds: [{ type: Schema.Types.ObjectId }],
            startedAt: { type: Date, required: true },
          },
          { _id: false },
        ),
      ],
      default: undefined,
    },
    offers: {
      type: [
        new Schema<ILiveOffer>({
          driverId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
          sessionId: { type: Schema.Types.ObjectId, ref: 'CommuteSession', required: true },
          rideId: { type: Schema.Types.ObjectId, ref: 'Ride', required: true },
          round: { type: Number, required: true },
          rank: { type: Number, required: true },
          status: { type: String, enum: ['offered', 'accepted', 'declined', 'expired', 'withdrawn'], required: true },
          offeredAt: { type: Date, required: true },
          expiresAt: { type: Date, required: true },
          respondedAt: { type: Date },
          withdrawReason: { type: String, enum: ['taken', 'cancelled', 'expired', 'seat_full', 'driver_offline'] },
          metrics: {
            pickupOffsetM: Number,
            dropOffsetM: Number,
            detourM: Number,
            detourMin: Number,
            pickupEtaMin: Number,
          },
        }),
      ],
      default: undefined,
    },
    closeReason: {
      type: String,
      enum: ['accepted', 'passenger_cancelled', 'no_match', 'expired', 'no_eligible_drivers', 'migrated_stale'],
    },
    closedAt: { type: Date },
  },
  {
    timestamps: true,
  }
);

// GeoJSON 2D Sphere Indexes
rideRequestSchema.index({ 'pickupPoint.location': '2dsphere' });
rideRequestSchema.index({ 'dropPoint.location': '2dsphere' });

// Compound indexes
rideRequestSchema.index({ rideId: 1, passengerId: 1 });
rideRequestSchema.index({ rideId: 1, passengerId: 1 }, {
  name: 'unique_active_ride_request', unique: true,
  partialFilterExpression: { requestStatus: { $in: [RequestStatus.PENDING, RequestStatus.ACCEPTED] } },
});
rideRequestSchema.index({ passengerId: 1, requestStatus: 1 });
rideRequestSchema.index(
  { passengerId: 1 },
  {
    name: 'unique_active_passenger_broadcast',
    unique: true,
    partialFilterExpression: {
      requestStatus: { $in: [RequestStatus.BROADCASTING] },
    },
  }
);

// M6 live commute
rideRequestSchema.index({ 'offers.driverId': 1, 'offers.status': 1 });
rideRequestSchema.index({ mode: 1, requestStatus: 1, expiresAt: 1 });
rideRequestSchema.index(
  { passengerId: 1, clientRequestId: 1 },
  { name: 'unique_passenger_client_request', unique: true, partialFilterExpression: { clientRequestId: { $type: 'string' } } },
);

export const RideRequest = mongoose.model<IRideRequest>('RideRequest', rideRequestSchema);
