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

export type AnnouncementFanoutStatus = 'pending' | 'done' | 'failed';

export interface ICampusAnnouncement extends Document {
  title: string;
  body: string;
  targetAudience: AnnouncementAudience;
  status: AnnouncementStatus;
  authorId: mongoose.Types.ObjectId;
  publishedAt?: Date;
  expiresAt?: Date;
  archivedAt?: Date;
  deliveredCount: number;
  fanoutStatus: AnnouncementFanoutStatus;
  fanoutAttempts: number;
  fanoutHeartbeatAt?: Date;
  capped?: boolean;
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
    archivedAt: {
      type: Date,
    },
    deliveredCount: {
      type: Number,
      default: 0,
    },
    fanoutStatus: {
      type: String,
      enum: ['pending', 'done', 'failed'],
      default: 'pending',
      index: true,
    },
    fanoutAttempts: {
      type: Number,
      default: 0,
    },
    // Bumped after every delivered batch so slow in-flight fan-outs are never mistaken for stuck ones.
    fanoutHeartbeatAt: {
      type: Date,
    },
    // True when delivery stopped at the recipient hard cap (more eligible users existed).
    capped: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

export const Announcement = mongoose.model<ICampusAnnouncement>('Announcement', announcementSchema);

/** Atomic per-author hourly counter backing the announcement rate limit. */
export interface IAnnouncementRateBucket extends Document {
  authorId: mongoose.Types.ObjectId;
  hourBucket: number;
  count: number;
  expiresAt: Date;
}

const rateBucketSchema = new Schema<IAnnouncementRateBucket>({
  authorId: { type: Schema.Types.ObjectId, required: true },
  hourBucket: { type: Number, required: true },
  count: { type: Number, default: 0 },
  expiresAt: { type: Date, required: true, expires: 0 },
});
rateBucketSchema.index({ authorId: 1, hourBucket: 1 }, { unique: true });

export const AnnouncementRateBucket = mongoose.model<IAnnouncementRateBucket>('AnnouncementRateBucket', rateBucketSchema);
