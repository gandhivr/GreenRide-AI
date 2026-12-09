/**
 * M6: a driver's live "online" session for one direction of their saved commute. Kept apart from
 * Ride: the session is availability (who can take a ride request now), the Ride is the trip that
 * bookings attach to. A home area is stored snapped (~500 m), never the exact home point.
 */
import mongoose, { Schema, Document } from 'mongoose';
import type { IGeoPoint } from './ride.model.js';

export type LiveDirection = 'to_campus' | 'from_campus';
export type SessionPhase = 'waiting_at_origin' | 'moving' | 'arrived';
export type SessionEndReason =
  | 'driver_offline'
  | 'expired'
  | 'heartbeat_lost'
  | 'arrived'
  | 'suspended'
  | 'driver_revoked'
  | 'vehicle_revoked'
  | 'ride_cancelled'
  | 'ride_completed';

export interface ISessionEndpoint {
  kind: 'home_area' | 'gate' | 'meeting_point';
  refId?: string;
  label: string;
  location: IGeoPoint;
}

export interface ICommuteSession extends Document {
  driverId: mongoose.Types.ObjectId;
  driverProfileId: mongoose.Types.ObjectId;
  vehicleId: mongoose.Types.ObjectId;
  templateId?: mongoose.Types.ObjectId;
  direction: LiveDirection;
  campusId: string;
  gateId: string;
  origin: ISessionEndpoint;
  destination: ISessionEndpoint;
  /** [lng, lat] waypoints: origin → the routine's stops in this direction's order → destination. */
  route: [number, number][];
  departAt: Date;
  startedAt: Date;
  expiresAt: Date;
  seatsOffered: number;
  /** Seats taken by live bookings during this session. */
  seatsBooked: number;
  rideId: mongoose.Types.ObjectId;
  rideOrigin: 'created' | 'reused' | 'reused_moved';
  rideDepartureBefore?: Date;
  status: 'online' | 'ended';
  endedAt?: Date;
  endReason?: SessionEndReason;
  phase: SessionPhase;
  lastHeartbeatAt: Date;
  lastGps?: { location: IGeoPoint; accuracyM?: number; capturedAt: Date };
  progressM: number;
  /** Where dispatch measures from: the origin while waiting, the last GPS fix while moving. */
  dispatchPoint?: IGeoPoint;
  openOfferId?: mongoose.Types.ObjectId | null;
  openOfferRequestId?: mongoose.Types.ObjectId | null;
  /** Random per session, for the radar (never the driver or ride id). */
  radarMarkerId: string;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

const point = new Schema<IGeoPoint>(
  {
    type: { type: String, enum: ['Point'], default: 'Point', required: true },
    coordinates: { type: [Number], required: true },
  },
  { _id: false },
);

const endpoint = new Schema<ISessionEndpoint>(
  {
    kind: { type: String, enum: ['home_area', 'gate', 'meeting_point'], required: true },
    refId: { type: String },
    label: { type: String, required: true, trim: true, maxlength: 200 },
    location: { type: point, required: true },
  },
  { _id: false },
);

const commuteSessionSchema = new Schema<ICommuteSession>(
  {
    driverId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    driverProfileId: { type: Schema.Types.ObjectId, ref: 'DriverProfile', required: true },
    vehicleId: { type: Schema.Types.ObjectId, ref: 'Vehicle', required: true },
    templateId: { type: Schema.Types.ObjectId, ref: 'RecurringTemplate' },
    direction: { type: String, enum: ['to_campus', 'from_campus'], required: true },
    campusId: { type: String, required: true },
    gateId: { type: String, required: true },
    origin: { type: endpoint, required: true },
    destination: { type: endpoint, required: true },
    route: { type: [[Number]], required: true },
    departAt: { type: Date, required: true },
    startedAt: { type: Date, required: true },
    expiresAt: { type: Date, required: true },
    seatsOffered: { type: Number, required: true, min: 1, max: 8 },
    seatsBooked: { type: Number, default: 0, min: 0 },
    rideId: { type: Schema.Types.ObjectId, ref: 'Ride', required: true },
    rideOrigin: { type: String, enum: ['created', 'reused', 'reused_moved'], required: true },
    rideDepartureBefore: { type: Date },
    status: { type: String, enum: ['online', 'ended'], default: 'online', required: true },
    endedAt: { type: Date },
    endReason: {
      type: String,
      enum: [
        'driver_offline',
        'expired',
        'heartbeat_lost',
        'arrived',
        'suspended',
        'driver_revoked',
        'vehicle_revoked',
        'ride_cancelled',
        'ride_completed',
      ],
    },
    phase: { type: String, enum: ['waiting_at_origin', 'moving', 'arrived'], required: true },
    lastHeartbeatAt: { type: Date, required: true },
    lastGps: {
      type: new Schema(
        {
          location: { type: point, required: true },
          accuracyM: { type: Number },
          capturedAt: { type: Date, required: true },
        },
        { _id: false },
      ),
    },
    progressM: { type: Number, default: 0 },
    dispatchPoint: { type: point },
    openOfferId: { type: Schema.Types.ObjectId, default: null },
    openOfferRequestId: { type: Schema.Types.ObjectId, default: null },
    radarMarkerId: { type: String, required: true },
    version: { type: Number, default: 0 },
  },
  { timestamps: true },
);

// One online session per driver (the race between two go-online taps ends in ALREADY_ONLINE).
commuteSessionSchema.index(
  { driverId: 1 },
  { name: 'unique_online_session_per_driver', unique: true, partialFilterExpression: { status: 'online' } },
);
commuteSessionSchema.index({ dispatchPoint: '2dsphere' });
commuteSessionSchema.index({ status: 1, lastHeartbeatAt: 1 });
commuteSessionSchema.index({ status: 1, expiresAt: 1 });
commuteSessionSchema.index({ status: 1, campusId: 1, direction: 1 });
commuteSessionSchema.index({ rideId: 1 });
commuteSessionSchema.index({ driverId: 1, createdAt: -1 });

export const CommuteSession = mongoose.model<ICommuteSession>('CommuteSession', commuteSessionSchema);
