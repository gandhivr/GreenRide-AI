import mongoose, { Schema, Document } from 'mongoose';

/**
 * RideStatus Enum
 */
export enum RideStatus {
  UPCOMING = 'upcoming',
  SCHEDULED = 'scheduled',
  ACTIVE = 'active',
  ONGOING = 'ongoing',
  DRIVER_EN_ROUTE = 'driver_en_route',
  DRIVER_ARRIVED = 'driver_arrived',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
  EXPIRED = 'expired',
}

/**
 * RideType Enum
 */
export enum RideType {
  INSTANT = 'instant',
  SCHEDULED = 'scheduled',
  CAMPUS_SHUTTLE = 'campus_shuttle',
}

/**
 * RideVisibility Enum
 */
export enum RideVisibility {
  PUBLIC = 'public',
  CAMPUS_ONLY = 'campus_only',
  COMMUNITY_ONLY = 'community_only',
  WOMEN_ONLY = 'women_only',
}

/**
 * MusicPreference Enum
 */
export enum MusicPreference {
  ANY = 'any',
  NO_MUSIC = 'no_music',
  POP = 'pop',
  ROCK = 'rock',
  CLASSICAL = 'classical',
  INDIE = 'indie',
}

export interface IGeoPoint {
  type: 'Point';
  coordinates: [number, number]; // [longitude, latitude]
}

export interface IRideLocation {
  address: string;
  location: IGeoPoint;
  /** M5: the campus gate this endpoint is, when it is one. */
  gateId?: string;
}

export interface IIntermediateStop {
  name: string;
  location: IGeoPoint;
  stopOrder: number;
}

export interface ILiveRideLocation {
  address?: string;
  location: IGeoPoint;
  accuracyMeters?: number;
  heading?: number;
  speed?: number;
}

/**
 * IRide Interface
 * Core ride offer model linked to DriverProfile and Vehicle.
 */
export interface IRide extends Omit<Document, 'model'> {
  driverProfileId: mongoose.Types.ObjectId;
  driverId: mongoose.Types.ObjectId;
  vehicleId: mongoose.Types.ObjectId;
  source: IRideLocation;
  destination: IRideLocation;
  intermediateStops: IIntermediateStop[];
  coordinates: [number, number][];
  currentLocation?: ILiveRideLocation;
  locationCapturedAt?: Date;
  locationUpdatedAt?: Date;
  locationSequence?: number;
  routePolyline?: string;
  departureTime: Date;
  arrivalTime?: Date;
  estimatedArrival?: Date;
  availableSeats: number;
  bookedSeats: number;
  remainingSeats?: number; // Virtual field
  pricePerSeat: number;
  recurringRide: boolean;
  recurringDays: string[];
  recurringTemplateId?: mongoose.Types.ObjectId;
  occurrenceDate?: string;
  commuteType?: 'morning' | 'evening' | 'custom';
  isArrived?: boolean;
  arrivedAt?: Date;
  /** First time the driver started this trip (re-starting after a mid-trip arrival keeps it). */
  startedAt?: Date;
  rideStatus: RideStatus;
  rideType: RideType;
  rideVisibility: RideVisibility;
  maxDetourDistance: number; // in meters
  allowWomenOnly: boolean;
  allowLuggage: boolean;
  helmetAvailable: boolean;
  musicPreference: MusicPreference;
  estimatedDistance: number; // in km
  estimatedDuration: number; // in minutes
  isDeleted: boolean;
  deletedAt?: Date;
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

const liveLocationSchema = new Schema<ILiveRideLocation>(
  {
    address: { type: String, required: false, trim: true, default: '' },
    location: { type: geoPointSchema, required: true },
    accuracyMeters: { type: Number, required: false },
    heading: { type: Number, required: false },
    speed: { type: Number, required: false },
  },
  { _id: false }
);

const rideSchema: Schema<IRide> = new Schema(
  {
    driverProfileId: {
      type: Schema.Types.ObjectId,
      ref: 'DriverProfile',
      required: [true, 'DriverProfile ID is required'],
      index: true,
    },
    driverId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Driver User ID is required'],
      index: true,
    },
    vehicleId: {
      type: Schema.Types.ObjectId,
      ref: 'Vehicle',
      required: [true, 'Vehicle ID is required'],
      index: true,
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
    currentLocation: {
      type: liveLocationSchema,
    },
    locationCapturedAt: {
      type: Date,
    },
    locationUpdatedAt: {
      type: Date,
      index: true,
    },
    locationSequence: {
      type: Number,
      default: 0,
    },
    routePolyline: {
      type: String,
      default: '',
    },
    departureTime: {
      type: Date,
      required: [true, 'Departure time is required'],
      index: true,
    },
    arrivalTime: {
      type: Date,
    },
    estimatedArrival: {
      type: Date,
    },
    availableSeats: {
      type: Number,
      required: [true, 'Available seats is required'],
      min: 1,
    },
    bookedSeats: {
      type: Number,
      default: 0,
      min: 0,
    },
    pricePerSeat: {
      type: Number,
      default: 0,
      min: 0,
      max: 0, // Strict zero-cost university carpooling mandate: positive prices are rejected by DB
      get: () => 0, // Legacy records with old non-zero prices are always returned as 0 (free)
    },
    recurringRide: {
      type: Boolean,
      default: false,
    },
    recurringDays: {
      type: [String],
      default: [],
    },
    recurringTemplateId: {
      type: Schema.Types.ObjectId,
      ref: 'RecurringTemplate',
      index: true,
    },
    occurrenceDate: {
      type: String,
      index: true,
    },
    commuteType: {
      type: String,
      enum: ['morning', 'evening', 'custom'],
      default: 'custom',
      index: true,
    },
    isArrived: {
      type: Boolean,
      default: false,
    },
    arrivedAt: {
      type: Date,
    },
    startedAt: {
      type: Date,
    },
    rideStatus: {
      type: String,
      enum: Object.values(RideStatus),
      default: RideStatus.UPCOMING,
      index: true,
    },
    rideType: {
      type: String,
      enum: Object.values(RideType),
      default: RideType.SCHEDULED,
    },
    rideVisibility: {
      type: String,
      enum: Object.values(RideVisibility),
      default: RideVisibility.PUBLIC,
      index: true,
    },
    maxDetourDistance: {
      type: Number,
      default: 2000, // 2000 meters default detour limit
    },
    allowWomenOnly: {
      type: Boolean,
      default: false,
      index: true,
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
    estimatedDistance: {
      type: Number,
      default: 0,
    },
    estimatedDuration: {
      type: Number,
      default: 0,
    },
    isDeleted: {
      type: Boolean,
      default: false,
      index: true,
    },
    deletedAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
    optimisticConcurrency: true,
    toJSON: { virtuals: true, getters: true },
    toObject: { virtuals: true, getters: true },
  }
);

// Strict zero-cost pre-save guard
rideSchema.pre('save', function (next) {
  if (this.pricePerSeat !== 0) {
    this.pricePerSeat = 0;
  }
  next();
});

// Strict zero-cost pre-insertMany guard
rideSchema.pre('insertMany', function (next, docs) {
  if (Array.isArray(docs)) {
    for (const doc of docs) {
      if (doc && doc.pricePerSeat !== 0) {
        doc.pricePerSeat = 0;
      }
    }
  }
  next();
});

// Strict zero-cost query-based update guard (findOneAndUpdate, updateOne, updateMany, replaceOne)
export const sanitizeZeroCostUpdate = (update: any) => {
  if (!update) return;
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
    return;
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
};

const enforceZeroPriceOnRideQuery = function (this: any, next: (err?: any) => void) {
  const update = this.getUpdate();
  if (update) {
    sanitizeZeroCostUpdate(update);
  }
  next();
};

rideSchema.pre('findOneAndUpdate', enforceZeroPriceOnRideQuery);
rideSchema.pre('updateOne', enforceZeroPriceOnRideQuery);
rideSchema.pre('updateMany', enforceZeroPriceOnRideQuery);
rideSchema.pre('replaceOne', enforceZeroPriceOnRideQuery);

// Virtual field for remainingSeats = availableSeats - bookedSeats
rideSchema.virtual('remainingSeats').get(function (this: IRide) {
  return Math.max(0, (this.availableSeats || 0) - (this.bookedSeats || 0));
});

// Indexes for 2D Sphere GeoJSON location queries
rideSchema.index({ 'source.location': '2dsphere' });
rideSchema.index({ 'destination.location': '2dsphere' });
rideSchema.index({ 'intermediateStops.location': '2dsphere' });
rideSchema.index({ 'currentLocation.location': '2dsphere' });

// Compound indexes for fast ride discovery
rideSchema.index({ driverId: 1, isDeleted: 1, departureTime: -1 });
rideSchema.index({ rideStatus: 1, isDeleted: 1, departureTime: 1 });
rideSchema.index({ rideVisibility: 1, rideStatus: 1, isDeleted: 1, departureTime: 1 });
// Idempotency: prevent duplicate recurring rides for the same template, date, and commute period
rideSchema.index(
  { recurringTemplateId: 1, occurrenceDate: 1, commuteType: 1 },
  {
    name: 'unique_recurring_commute_occurrence',
    unique: true,
    partialFilterExpression: { recurringTemplateId: { $exists: true }, isDeleted: false },
  }
);

export const Ride = mongoose.model<IRide>('Ride', rideSchema);
