import mongoose, { Schema, Document } from 'mongoose';

export interface IAnnouncement {
  title: string;
  content: string;
  postedBy: mongoose.Types.ObjectId;
  createdAt: Date;
}

/**
 * ICommunity Interface
 * Commute route communities and group ride hubs.
 */
export interface ICommunity extends Document {
  routeName: string;
  description: string;
  coverImage?: string;
  members: mongoose.Types.ObjectId[];
  announcements: IAnnouncement[];
  createdBy: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const announcementSchema = new Schema<IAnnouncement>(
  {
    title: { type: String, required: true, trim: true },
    content: { type: String, required: true, trim: true },
    postedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const communitySchema: Schema<ICommunity> = new Schema(
  {
    routeName: {
      type: String,
      required: [true, 'Route name is required'],
      unique: true,
      trim: true,
      index: true,
    },
    description: {
      type: String,
      default: '',
      trim: true,
    },
    coverImage: {
      type: String,
      default: '',
    },
    members: [
      {
        type: Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    announcements: {
      type: [announcementSchema],
      default: [],
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Creator User ID is required'],
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

export const Community = mongoose.model<ICommunity>('Community', communitySchema);
