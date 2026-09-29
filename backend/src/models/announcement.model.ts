import mongoose, { Schema, Document } from 'mongoose';

export enum AnnouncementAudience {
  ALL = 'ALL',
  STUDENTS = 'STUDENTS',
  DRIVERS = 'DRIVERS',
}

export enum AnnouncementStatus {
  DRAFT = 'DRAFT',
  PUBLISHED = 'PUBLISHED',
  ARCHIVED = 'ARCHIVED',
}

export interface ICampusAnnouncement extends Document {
  title: string;
  body: string;
  targetAudience: AnnouncementAudience;
  status: AnnouncementStatus;
  authorId: mongoose.Types.ObjectId;
  publishedAt?: Date;
  expiresAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const announcementSchema = new Schema<ICampusAnnouncement>(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    body: {
      type: String,
      required: true,
      trim: true,
      maxlength: 5000,
    },
    targetAudience: {
      type: String,
      enum: Object.values(AnnouncementAudience),
      default: AnnouncementAudience.ALL,
      index: true,
    },
    status: {
      type: String,
      enum: Object.values(AnnouncementStatus),
      default: AnnouncementStatus.PUBLISHED,
      index: true,
    },
    authorId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    publishedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    expiresAt: {
      type: Date,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

export const Announcement = mongoose.model<ICampusAnnouncement>('Announcement', announcementSchema);
