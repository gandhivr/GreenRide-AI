import mongoose, { Schema, Document } from 'mongoose';
import { IGeoPoint, IRideLocation } from './ride.model.js';

/**
 * MessageType Enum
 * Supports rich multi-modal messages.
 */
export enum MessageType {
  TEXT = 'text',
  IMAGE = 'image',
  FILE = 'file',
  LOCATION = 'location',
  VOICE = 'voice',
  SYSTEM = 'system',
}

/**
 * IChat Interface
 * Rich in-ride chat communication model.
 */
export interface IChat extends Document {
  rideId: mongoose.Types.ObjectId;
  sender: mongoose.Types.ObjectId;
  receiver?: mongoose.Types.ObjectId;
  message: string;
  messageType: MessageType;
  fileUrl?: string;
  voiceDuration?: number; // in seconds
  locationData?: IRideLocation;
  seen: boolean;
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

const chatSchema: Schema<IChat> = new Schema(
  {
    rideId: {
      type: Schema.Types.ObjectId,
      ref: 'Ride',
      required: [true, 'Ride ID is required'],
      index: true,
    },
    sender: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Sender User ID is required'],
      index: true,
    },
    receiver: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      index: true,
    },
    message: {
      type: String,
      default: '',
      trim: true,
    },
    messageType: {
      type: String,
      enum: Object.values(MessageType),
      default: MessageType.TEXT,
    },
    fileUrl: {
      type: String,
      default: '',
    },
    voiceDuration: {
      type: Number,
      default: 0,
    },
    locationData: {
      type: locationSchema,
    },
    seen: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

chatSchema.index({ rideId: 1, createdAt: 1 });
chatSchema.index({ sender: 1, receiver: 1, createdAt: -1 });

export const Chat = mongoose.model<IChat>('Chat', chatSchema);
