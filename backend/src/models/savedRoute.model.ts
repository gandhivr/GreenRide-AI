import mongoose, { Document, Schema, Model } from 'mongoose';

export interface ISavedRouteLocation {
  address: string;
  location: {
    type: 'Point';
    coordinates: [number, number]; // [longitude, latitude]
  };
  pickupLandmark?: string;
  pickupNotes?: string;
}

export interface ISavedRoute extends Document {
  userId: mongoose.Types.ObjectId;
  name: string;
  source: ISavedRouteLocation;
  destination: ISavedRouteLocation;
  preferredDepartureTime?: string; // HH:mm
  preferredDays?: number[]; // 0=Sun, 1=Mon, ..., 6=Sat
  walkingRadiusMeters: number;
  isDefault: boolean;
  order: number;
  createdAt: Date;
  updatedAt: Date;
}

const savedRouteLocationSchema = new Schema<ISavedRouteLocation>(
  {
    address: { type: String, required: true, trim: true, maxlength: 250 },
    location: {
      type: {
        type: String,
        enum: ['Point'],
        default: 'Point',
        required: true,
      },
      coordinates: {
        type: [Number], // [lng, lat]
        required: true,
        validate: {
          validator: (coords: number[]) =>
            Array.isArray(coords) &&
            coords.length === 2 &&
            coords[0] >= -180 &&
            coords[0] <= 180 &&
            coords[1] >= -90 &&
            coords[1] <= 90,
          message: 'Coordinates must be valid [longitude, latitude]',
        },
      },
    },
    pickupLandmark: { type: String, trim: true, maxlength: 120 },
    pickupNotes: { type: String, trim: true, maxlength: 300 },
  },
  { _id: false }
);

const savedRouteSchema = new Schema<ISavedRoute>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    source: {
      type: savedRouteLocationSchema,
      required: true,
    },
    destination: {
      type: savedRouteLocationSchema,
      required: true,
    },
    preferredDepartureTime: {
      type: String,
      trim: true,
      match: [/^([01]\d|2[0-3]):([0-5]\d)$/, 'Preferred departure time must be in HH:mm format'],
    },
    preferredDays: {
      type: [Number],
      default: [1, 2, 3, 4, 5], // Default weekdays Mon-Fri
      validate: {
        validator: (days: number[]) => days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6),
        message: 'Days must be integers between 0 (Sunday) and 6 (Saturday)',
      },
    },
    walkingRadiusMeters: {
      type: Number,
      default: 500,
      min: 50,
      max: 5000,
    },
    isDefault: {
      type: Boolean,
      default: false,
    },
    order: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

// Prevent duplicate names per user
savedRouteSchema.index({ userId: 1, name: 1 }, { unique: true });
savedRouteSchema.index({ 'source.location': '2dsphere' });
savedRouteSchema.index({ 'destination.location': '2dsphere' });

export const SavedRoute: Model<ISavedRoute> =
  mongoose.models.SavedRoute || mongoose.model<ISavedRoute>('SavedRoute', savedRouteSchema);
