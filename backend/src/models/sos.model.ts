import mongoose, { Schema, Document } from 'mongoose';
import { IGeoPoint, IRideLocation } from './ride.model.js';

/**
 * EmergencyStatus Enum
 */
export enum EmergencyStatus {
  TRIGGERED = 'triggered',
  ACKNOWLEDGED = 'acknowledged',
  RESOLVING = 'resolving',
  RESOLVED = 'resolved',
  FALSE_ALARM = 'false_alarm',
}

export interface IEmergencyContactInfo {
  name: string;
  phone: string;
  relationship: string;
  notifiedAt?: Date;
}

/**
 * ISOS Interface
 * Emergency safety trigger document with location tracking and media evidence.
 */
export interface ISOS extends Document {
  userId: mongoose.Types.ObjectId;
  rideId?: mongoose.Types.ObjectId;
  currentLocation: IRideLocation;
  emergencyMessage: string;
  emergencyStatus: EmergencyStatus;
  emergencyContact?: IEmergencyContactInfo;
  audioRecordingUrl?: string;
  batteryLevel?: number;
  nearestPoliceStation?: string;
  responderIds: mongoose.Types.ObjectId[];
  resolvedAt?: Date;
  resolvedBy?: mongoose.Types.ObjectId;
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

const emergencyContactInfoSchema = new Schema<IEmergencyContactInfo>(
  {
    name: { type: String, required: true },
    phone: { type: String, required: true },
    relationship: { type: String, default: '' },
    notifiedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const sosSchema: Schema<ISOS> = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ID is required'],
      index: true,
    },
    rideId: {
      type: Schema.Types.ObjectId,
      ref: 'Ride',
      index: true,
    },
    currentLocation: {
      type: locationSchema,
      required: true,
    },
    emergencyMessage: {
      type: String,
      default: 'EMERGENCY: Immediate assistance required!',
      trim: true,
    },
    emergencyStatus: {
      type: String,
      enum: Object.values(EmergencyStatus),
      default: EmergencyStatus.TRIGGERED,
      index: true,
    },
    emergencyContact: {
      type: emergencyContactInfoSchema,
    },
    audioRecordingUrl: {
      type: String,
      default: '',
    },
    batteryLevel: {
      type: Number,
      min: 0,
      max: 100,
    },
    nearestPoliceStation: {
      type: String,
      default: '',
    },
    responderIds: [
      {
        type: Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    resolvedAt: {
      type: Date,
    },
    resolvedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    timestamps: true,
  }
);

// 2D Sphere spatial index on location
sosSchema.index({ 'currentLocation.location': '2dsphere' });
sosSchema.index({ userId: 1, createdAt: -1 });

export const SOS = mongoose.model<ISOS>('SOS', sosSchema);
