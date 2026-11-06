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
  createdAt: Date;
  updatedAt: Date;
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

export const RideRequest = mongoose.model<IRideRequest>('RideRequest', rideRequestSchema);
