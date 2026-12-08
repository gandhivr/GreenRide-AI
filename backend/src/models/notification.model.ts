import mongoose, { Schema, Document } from 'mongoose';

/**
 * NotificationPriority Enum
 */
export enum NotificationPriority {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  URGENT = 'urgent',
}

export enum NotificationCategory {
  RIDE = 'RIDE',
  VERIFICATION = 'VERIFICATION',
  COMMUTE = 'COMMUTE',
  SAFETY = 'SAFETY',
  SUPPORT = 'SUPPORT',
  SYSTEM = 'SYSTEM',
}

export enum NotificationChannel {
  IN_APP = 'IN_APP',
  EMAIL = 'EMAIL',
  SMS = 'SMS',
}

export enum DeliveryStatus {
  PENDING = 'PENDING',
  SENT = 'SENT',
  DELIVERED = 'DELIVERED',
  FAILED = 'FAILED',
  TERMINAL_FAILURE = 'TERMINAL_FAILURE',
}

/**
 * INotification Interface
 * Backwards compatible with Phase 1 verification notifications while supporting Phase 2 general & ride alerts and Phase 6 outbox pipeline.
 */
export interface INotification extends Document {
  userId: mongoose.Types.ObjectId;
  type: string;
  notificationType?: string;
  category: NotificationCategory;
  channel: NotificationChannel;
  deliveryStatus: DeliveryStatus;
  retryCount: number;
  maxRetries: number;
  nextRetryAt?: Date;
  dedupKey?: string;
  announcementId?: mongoose.Types.ObjectId;
  errorMessage?: string;
  sentAt?: Date;
  deliveredAt?: Date;
  readAt?: Date;
  title: string;
  message: string;
  description?: string;
  priority: NotificationPriority;
  isRead: boolean;
  actionUrl?: string;
  metadata?: Record<string, any>;
  // Phase 1 Verification Fields
  studentDetails?: {
    fullName: string;
    email: string;
    university: string;
    enrollmentNumber?: string;
  };
  idCardImages?: {
    front: string;
    back: string;
  };
  ocrData?: {
    studentName?: string;
    enrollmentNumber?: string;
    universityName?: string;
    mobileNumber?: string;
    rawTextFront?: string;
    rawTextBack?: string;
  };
  masterData?: {
    studentName?: string;
    enrollmentNumber?: string;
    universityName?: string;
    mobileNumber?: string;
  };
  verificationScore?: number;
  verifiedByAI?: boolean;
  status?: 'pending' | 'approved' | 'rejected' | 'superseded';
  rejectionReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

const notificationSchema: Schema<INotification> = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    type: {
      type: String,
      default: 'SYSTEM',
      index: true,
    },
    notificationType: {
      type: String,
      default: 'SYSTEM',
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    message: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      default: '',
    },
    priority: {
      type: String,
      enum: Object.values(NotificationPriority),
      default: NotificationPriority.MEDIUM,
      index: true,
    },
    isRead: {
      type: Boolean,
      default: false,
      index: true,
    },
    category: {
      type: String,
      enum: Object.values(NotificationCategory),
      default: NotificationCategory.SYSTEM,
      index: true,
    },
    channel: {
      type: String,
      enum: Object.values(NotificationChannel),
      default: NotificationChannel.IN_APP,
      index: true,
    },
    deliveryStatus: {
      type: String,
      enum: Object.values(DeliveryStatus),
      default: DeliveryStatus.DELIVERED,
      index: true,
    },
    retryCount: {
      type: Number,
      default: 0,
    },
    maxRetries: {
      type: Number,
      default: 3,
    },
    nextRetryAt: {
      type: Date,
      index: true,
    },
    announcementId: {
      type: Schema.Types.ObjectId,
      ref: 'Announcement',
    },
    dedupKey: {
      type: String,
      sparse: true,
      index: true,
    },
    errorMessage: {
      type: String,
      default: '',
    },
    sentAt: {
      type: Date,
    },
    deliveredAt: {
      type: Date,
    },
    readAt: {
      type: Date,
    },
    actionUrl: {
      type: String,
      default: '',
    },
    metadata: {
      type: Schema.Types.Mixed,
      default: {},
    },
    // Phase 1 verification sub-schemas preserved
    studentDetails: {
      fullName: { type: String, default: '' },
      email: { type: String, default: '' },
      university: { type: String, default: '' },
      enrollmentNumber: { type: String, default: '' },
    },
    idCardImages: {
      front: { type: String, default: '' },
      back: { type: String, default: '' },
    },
    ocrData: {
      studentName: { type: String, default: '' },
      enrollmentNumber: { type: String, default: '' },
      universityName: { type: String, default: '' },
      mobileNumber: { type: String, default: '' },
      rawTextFront: { type: String, default: '' },
      rawTextBack: { type: String, default: '' },
    },
    masterData: {
      studentName: { type: String, default: '' },
      enrollmentNumber: { type: String, default: '' },
      universityName: { type: String, default: '' },
      mobileNumber: { type: String, default: '' },
    },
    verificationScore: {
      type: Number,
      default: 0,
    },
    verifiedByAI: {
      type: Boolean,
      default: false,
    },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected', 'superseded'],
      default: 'pending',
    },
    rejectionReason: {
      type: String,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

/**
 * A STUDENT_VERIFICATION record is a reviewer's work item stored under the STUDENT's id, so the
 * student's own notification list returns it. Its reviewer-only parts are derived from the roster
 * (looked up by a self-typed enrollment number or name) and must never reach the student: that would
 * make the ID upload a roster lookup (review #35). JSON output therefore drops them; the reviewer
 * queue reads them explicitly with toObject().
 */
const REVIEWER_ONLY_FIELDS = ['studentDetails', 'ocrData', 'masterData', 'verificationScore', 'metadata'] as const;
notificationSchema.set('toJSON', {
  transform: (_doc, ret: Record<string, any>) => {
    if (ret.type === 'STUDENT_VERIFICATION') for (const field of REVIEWER_ONLY_FIELDS) delete ret[field];
    return ret;
  },
});

notificationSchema.index({ userId: 1, isRead: 1, createdAt: -1 });
// Fan-out idempotency: at most one delivered copy of an announcement per user.
notificationSchema.index(
  { announcementId: 1, userId: 1 },
  { unique: true, partialFilterExpression: { announcementId: { $exists: true } } }
);

export const Notification = mongoose.model<INotification>('Notification', notificationSchema);
