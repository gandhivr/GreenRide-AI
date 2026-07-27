import mongoose, { Schema, Document } from 'mongoose';
import { IGeoPoint, IRideLocation } from './ride.model.js';

/**
 * ICampusEvent Interface
 * College event document integrated with ride-share discovery.
 */
export interface ICampusEvent extends Document {
  title: string;
  description: string;
  eventDate: Date;
  location: IRideLocation;
  organizer: string;
  bannerImage?: string;
  relatedRideSuggestions: mongoose.Types.ObjectId[];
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

const campusEventSchema: Schema<ICampusEvent> = new Schema(
  {
    title: {
      type: String,
      required: [true, 'Event title is required'],
      trim: true,
      index: true,
    },
    description: {
      type: String,
      default: '',
      trim: true,
    },
    eventDate: {
      type: Date,
      required: [true, 'Event date is required'],
      index: true,
    },
    location: {
      type: locationSchema,
      required: true,
    },
    organizer: {
      type: String,
      default: 'L. J. University',
      trim: true,
    },
    bannerImage: {
      type: String,
      default: '',
    },
    relatedRideSuggestions: [
      {
        type: Schema.Types.ObjectId,
        ref: 'Ride',
      },
    ],
  },
  {
    timestamps: true,
  }
);

campusEventSchema.index({ 'location.location': '2dsphere' });
campusEventSchema.index({ eventDate: 1 });

export const CampusEvent = mongoose.model<ICampusEvent>('CampusEvent', campusEventSchema);
