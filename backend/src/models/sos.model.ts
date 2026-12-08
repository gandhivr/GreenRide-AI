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

export type ActorRole = 'passenger' | 'driver';

/**
 * ISOS Interface
 * Emergency safety trigger document with location tracking and audit trail.
 */
export interface ISOS extends Document {
  userId: mongoose.Types.ObjectId;
  rideId?: mongoose.Types.ObjectId;
  actorRole: ActorRole;
  emergencyType: string;
  currentLocation?: IRideLocation;
  accuracyMeters?: number;
  emergencyMessage: string;
  emergencyStatus: EmergencyStatus;
  emergencyContact?: IEmergencyContactInfo;
  audioRecordingUrl?: string;
  batteryLevel?: number;
  nearestPoliceStation?: string;
  responderIds: mongoose.Types.ObjectId[];
  acknowledgedAt?: Date;
  acknowledgedBy?: mongoose.Types.ObjectId;
  resolvedAt?: Date;
  resolvedBy?: mongoose.Types.ObjectId;
  resolutionNotes?: string;
  /**
   * M4: evidence behind each stage the reporter sees. staffNotified = in-app alerts created for
   * Safety Operators / System Admins; liveDelivered = how many of them had the app open; email =
   * what the mail provider answered (simulated is never reported as sent).
   */
  delivery?: {
    recordedAt?: Date;
    staffNotified?: { count: number; at?: Date };
    liveDelivered?: { count: number; at?: Date };
    email?: {
      status?: 'not_configured' | 'sending' | 'simulated' | 'accepted' | 'failed' | 'gave_up' | 'stopped';
      at?: Date;
      messageId?: string;
      attempts?: number;
      lastError?: string;
      nextAttemptAt?: Date;
      /** When the current 'sending' attempt was claimed; a stale claim is reclaimed by the retry job. */
      claimedAt?: Date;
    };
  };
  /** Goes up by one on every change the reporter can see, so a page never applies an older state. */
  statusVersion?: number;
  createdAt: Date;
  updatedAt: Date;
}

const geoPointSchema = new Schema<IGeoPoint>(
  {
    type: { type: String, enum: ['Point'], default: 'Point', required: true },
    coordinates: { type: [Number], required: true }, // [longitude, latitude]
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
    actorRole: {
      type: String,
      enum: ['passenger', 'driver'],
      default: 'passenger',
      required: true,
      index: true,
    },
    emergencyType: {
      type: String,
      default: 'other',
      trim: true,
      index: true,
    },
    currentLocation: {
      type: locationSchema,
      required: false,
    },
    accuracyMeters: {
      type: Number,
    },
    emergencyMessage: {
      type: String,
      default: 'EMERGENCY: Immediate assistance required!',
      trim: true,
      maxlength: 500,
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
    acknowledgedAt: {
      type: Date,
    },
    acknowledgedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    resolvedAt: {
      type: Date,
    },
    resolvedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    resolutionNotes: {
      type: String,
      default: '',
      trim: true,
    },
    delivery: {
      /** Set once the staff alerts were actually sent: before that, 0 means "not yet", not "nobody" (review #26). */
      recordedAt: { type: Date },
      staffNotified: { count: { type: Number, default: 0 }, at: { type: Date } },
      liveDelivered: { count: { type: Number, default: 0 }, at: { type: Date } },
      email: {
        // sending: in progress; gave_up: 5 failed attempts or no address any more; stopped: staff had
        // already responded, so retrying would only repeat a resolved alarm (reviews #21/#23/#25).
        // Absent: not recorded yet (the alert step could not store it); the retry job sends it.
        status: { type: String, enum: ['not_configured', 'sending', 'simulated', 'accepted', 'failed', 'gave_up', 'stopped'] },
        at: { type: Date },
        messageId: { type: String },
        attempts: { type: Number, default: 0 },
        lastError: { type: String },
        nextAttemptAt: { type: Date },
        claimedAt: { type: Date },
      },
    },
    statusVersion: { type: Number, default: 0 },
  },
  {
    timestamps: true,
  }
);
sosSchema.index({ 'delivery.email.status': 1, 'delivery.email.nextAttemptAt': 1 });

// 2D Sphere spatial index on location (sparse since location is optional)
sosSchema.index({ 'currentLocation.location': '2dsphere' }, { sparse: true });
sosSchema.index({ userId: 1, createdAt: -1 });
sosSchema.index({ emergencyStatus: 1, createdAt: -1 });

// Partial unique index: at most one active (non-terminal) SOS per (rideId, userId)
sosSchema.index(
  { rideId: 1, userId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      emergencyStatus: { $in: [EmergencyStatus.TRIGGERED, EmergencyStatus.ACKNOWLEDGED] },
    },
  }
);

export const SOS = mongoose.model<ISOS>('SOS', sosSchema);

