import mongoose, { Document, Schema, Model } from 'mongoose';
import { IGeoPoint, IRideLocation } from './ride.model.js';

export interface IRideAlert extends Document {
  passengerId: mongoose.Types.ObjectId;
  savedRouteId?: mongoose.Types.ObjectId;
  name?: string;
  source: IRideLocation;
  destination: IRideLocation;
  departureDate?: string; // YYYY-MM-DD (optional, if single date)
  earliestTime?: string; // HH:mm
  latestTime?: string; // HH:mm
  seatsNeeded: number;
  maxWalkingDistanceMeters: number;
  isActive: boolean;
  notifiedRideIds: mongoose.Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

const geoPointSchema = new Schema<IGeoPoint>(
  {
    type: {
      type: String,
      enum: ['Point'],
      default: 'Point',
      required: true,
    },
    coordinates: {
      type: [Number], // [lng, lat]
      required: true,
    },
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

const rideAlertSchema = new Schema<IRideAlert>(
  {
    passengerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    savedRouteId: {
      type: Schema.Types.ObjectId,
      ref: 'SavedRoute',
    },
    name: {
      type: String,
      trim: true,
      maxlength: 100,
    },
    source: {
      type: locationSchema,
      required: true,
    },
    destination: {
      type: locationSchema,
      required: true,
    },
    departureDate: {
      type: String, // YYYY-MM-DD
    },
    earliestTime: {
      type: String,
      match: [/^([01]\d|2[0-3]):([0-5]\d)$/, 'earliestTime must be in HH:mm format'],
    },
    latestTime: {
      type: String,
      match: [/^([01]\d|2[0-3]):([0-5]\d)$/, 'latestTime must be in HH:mm format'],
    },
    seatsNeeded: {
      type: Number,
      default: 1,
      min: 1,
      max: 6,
    },
    maxWalkingDistanceMeters: {
      type: Number,
      default: 1000,
      min: 50,
      max: 5000,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    notifiedRideIds: {
      type: [Schema.Types.ObjectId],
      ref: 'Ride',
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

rideAlertSchema.index({ passengerId: 1, isActive: 1 });
rideAlertSchema.index({ 'source.location': '2dsphere' });
rideAlertSchema.index({ 'destination.location': '2dsphere' });

export const RideAlert: Model<IRideAlert> =
  mongoose.models.RideAlert || mongoose.model<IRideAlert>('RideAlert', rideAlertSchema);
