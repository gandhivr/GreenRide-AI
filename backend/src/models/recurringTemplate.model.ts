import mongoose, { Document, Schema, Model } from 'mongoose';
import { MusicPreference, RideVisibility, IGeoPoint, IRideLocation, IIntermediateStop } from './ride.model.js';

export enum TemplateStatus {
  ACTIVE = 'ACTIVE',
  PAUSED = 'PAUSED',
  CANCELLED = 'CANCELLED',
}

export interface IRecurringTemplate extends Document {
  driverId: mongoose.Types.ObjectId;
  driverProfileId: mongoose.Types.ObjectId;
  vehicleId: mongoose.Types.ObjectId;
  name: string;
  source: IRideLocation;
  destination: IRideLocation;
  intermediateStops: IIntermediateStop[];
  coordinates: [number, number][];
  daysOfWeek: number[]; // 0=Sun, 1=Mon, ..., 6=Sat
  departureTime: string; // HH:mm format in Asia/Kolkata
  estimatedDistance: number; // km
  estimatedDuration: number; // minutes
  availableSeats: number;
  pricePerSeat: number;
  startDate: Date;
  endDate: Date;
  status: TemplateStatus;
  skippedDates: string[]; // YYYY-MM-DD format
  lastGeneratedThrough?: string; // YYYY-MM-DD format
  allowWomenOnly: boolean;
  allowLuggage: boolean;
  helmetAvailable: boolean;
  musicPreference: MusicPreference;
  rideVisibility: RideVisibility;
  version: number;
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

const intermediateStopSchema = new Schema<IIntermediateStop>(
  {
    name: { type: String, required: true, trim: true },
    location: { type: geoPointSchema, required: true },
    stopOrder: { type: Number, required: true },
  },
  { _id: false }
);

const recurringTemplateSchema = new Schema<IRecurringTemplate>(
  {
    driverId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    driverProfileId: {
      type: Schema.Types.ObjectId,
      ref: 'DriverProfile',
      required: true,
    },
    vehicleId: {
      type: Schema.Types.ObjectId,
      ref: 'Vehicle',
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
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
    intermediateStops: {
      type: [intermediateStopSchema],
      default: [],
    },
    coordinates: {
      type: [[Number]],
      default: [],
    },
    daysOfWeek: {
      type: [Number],
      required: true,
      validate: {
        validator: (days: number[]) =>
          Array.isArray(days) &&
          days.length > 0 &&
          days.length <= 7 &&
          days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6),
        message: 'daysOfWeek must contain unique integers between 0 (Sunday) and 6 (Saturday)',
      },
    },
    departureTime: {
      type: String,
      required: true,
      trim: true,
      match: [/^([01]\d|2[0-3]):([0-5]\d)$/, 'departureTime must be in HH:mm format'],
    },
    estimatedDistance: {
      type: Number,
      default: 0,
      min: 0,
    },
    estimatedDuration: {
      type: Number,
      default: 0,
      min: 0,
    },
    availableSeats: {
      type: Number,
      required: true,
      min: 1,
      max: 8,
    },
    pricePerSeat: {
      type: Number,
      default: 0,
      min: 0,
    },
    startDate: {
      type: Date,
      required: true,
    },
    endDate: {
      type: Date,
      required: true,
    },
    status: {
      type: String,
      enum: Object.values(TemplateStatus),
      default: TemplateStatus.ACTIVE,
      index: true,
    },
    skippedDates: {
      type: [String],
      default: [],
    },
    lastGeneratedThrough: {
      type: String,
    },
    allowWomenOnly: {
      type: Boolean,
      default: false,
    },
    allowLuggage: {
      type: Boolean,
      default: true,
    },
    helmetAvailable: {
      type: Boolean,
      default: false,
    },
    musicPreference: {
      type: String,
      enum: Object.values(MusicPreference),
      default: MusicPreference.ANY,
    },
    rideVisibility: {
      type: String,
      enum: Object.values(RideVisibility),
      default: RideVisibility.PUBLIC,
    },
    version: {
      type: Number,
      default: 1,
    },
  },
  {
    timestamps: true,
  }
);

recurringTemplateSchema.index({ driverId: 1, status: 1 });
recurringTemplateSchema.index({ 'source.location': '2dsphere' });
recurringTemplateSchema.index({ 'destination.location': '2dsphere' });

export const RecurringTemplate: Model<IRecurringTemplate> =
  mongoose.models.RecurringTemplate ||
  mongoose.model<IRecurringTemplate>('RecurringTemplate', recurringTemplateSchema);
