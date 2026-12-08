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
  returnDepartureTime?: string; // HH:mm format for return journey
  commuteType: 'morning' | 'evening' | 'both';
  maxPickupRadiusMeters: number;
  maxRouteDeviationKm: number;
  preferredPickupAreas: string[];
  scheduleExceptions: {
    date: string;
    action: 'skip' | 'custom_time';
    customTime?: string;
  }[];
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
  /**
   * M5: the driver may no longer use a gate of this routine (or its gate could not be resolved), so it
   * generates no rides until the driver is confirmed for that campus or saves a valid gate again.
   * Existing rides are left alone.
   */
  needsAffiliationReview?: boolean;
  affiliationReviewReason?: 'not_permitted' | 'gate_unresolved';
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
    /** M5: set by the server when this endpoint is a campus gate (canonical coordinates stored). */
    gateId: { type: String },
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
    returnDepartureTime: {
      type: String,
      trim: true,
      match: [/^([01]\d|2[0-3]):([0-5]\d)$/, 'returnDepartureTime must be in HH:mm format'],
    },
    commuteType: {
      type: String,
      enum: ['morning', 'evening', 'both'],
      default: 'both',
    },
    maxPickupRadiusMeters: {
      type: Number,
      default: 2000,
      min: 200,
      max: 10000,
    },
    maxRouteDeviationKm: {
      type: Number,
      default: 3,
      min: 0,
      max: 20,
    },
    preferredPickupAreas: {
      type: [String],
      default: [],
    },
    scheduleExceptions: [
      {
        date: { type: String, required: true },
        action: { type: String, enum: ['skip', 'custom_time'], required: true },
        customTime: { type: String },
      },
    ],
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
      max: 0, // Free university carpooling: strictly zero
      get: () => 0,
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
    needsAffiliationReview: {
      type: Boolean,
      default: false,
    },
    affiliationReviewReason: {
      type: String,
      enum: ['not_permitted', 'gate_unresolved'],
    },
    version: {
      type: Number,
      default: 1,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true, getters: true },
    toObject: { virtuals: true, getters: true },
  }
);

recurringTemplateSchema.pre('save', function (next) {
  if (this.pricePerSeat !== 0) {
    this.pricePerSeat = 0;
  }
  next();
});

// Strict zero-cost pre-insertMany guard
recurringTemplateSchema.pre('insertMany', function (next, docs) {
  if (Array.isArray(docs)) {
    for (const doc of docs) {
      if (doc && doc.pricePerSeat !== 0) {
        doc.pricePerSeat = 0;
      }
    }
  }
  next();
});

const enforceZeroPriceOnTemplateQuery = function (this: any, next: (err?: any) => void) {
  const update = this.getUpdate();
  if (update) {
    if (Array.isArray(update)) {
      for (const stage of update) {
        if (stage && typeof stage === 'object') {
          if (stage.$set && stage.$set.pricePerSeat !== undefined) {
            stage.$set.pricePerSeat = 0;
          }
          if (stage.$inc && stage.$inc.pricePerSeat !== undefined) {
            delete stage.$inc.pricePerSeat;
            stage.$set = stage.$set || {};
            stage.$set.pricePerSeat = 0;
          }
          if (stage.$setOnInsert && stage.$setOnInsert.pricePerSeat !== undefined) {
            stage.$setOnInsert.pricePerSeat = 0;
          }
        }
      }
      return next();
    }
    if (update.pricePerSeat !== undefined && update.pricePerSeat !== 0) {
      update.pricePerSeat = 0;
    }
    if (update.$set && update.$set.pricePerSeat !== undefined && update.$set.pricePerSeat !== 0) {
      update.$set.pricePerSeat = 0;
    }
    if (update.$inc && update.$inc.pricePerSeat !== undefined) {
      delete update.$inc.pricePerSeat;
      update.$set = update.$set || {};
      update.$set.pricePerSeat = 0;
    }
    if (update.$setOnInsert && update.$setOnInsert.pricePerSeat !== undefined && update.$setOnInsert.pricePerSeat !== 0) {
      update.$setOnInsert.pricePerSeat = 0;
    }
  }
  next();
};

recurringTemplateSchema.pre('findOneAndUpdate', enforceZeroPriceOnTemplateQuery);
recurringTemplateSchema.pre('updateOne', enforceZeroPriceOnTemplateQuery);
recurringTemplateSchema.pre('updateMany', enforceZeroPriceOnTemplateQuery);
recurringTemplateSchema.pre('replaceOne', enforceZeroPriceOnTemplateQuery);

recurringTemplateSchema.index({ driverId: 1, status: 1 });
// M5: the rolling generator skips routines waiting for an affiliation review.
recurringTemplateSchema.index({ status: 1, needsAffiliationReview: 1 });
recurringTemplateSchema.index({ 'source.location': '2dsphere' });
recurringTemplateSchema.index({ 'destination.location': '2dsphere' });

export const RecurringTemplate: Model<IRecurringTemplate> =
  mongoose.models.RecurringTemplate ||
  mongoose.model<IRecurringTemplate>('RecurringTemplate', recurringTemplateSchema);
