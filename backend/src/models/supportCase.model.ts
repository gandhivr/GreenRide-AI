import mongoose, { Schema, Document } from 'mongoose';

export enum CaseCategory {
  UNSAFE_DRIVING = 'UNSAFE_DRIVING',
  HARASSMENT = 'HARASSMENT',
  NO_SHOW = 'NO_SHOW',
  PAYMENT_DISPUTE = 'PAYMENT_DISPUTE',
  TECHNICAL_ISSUE = 'TECHNICAL_ISSUE',
  OTHER = 'OTHER',
}

export enum CaseStatus {
  OPEN = 'OPEN',
  IN_PROGRESS = 'IN_PROGRESS',
  RESOLVED = 'RESOLVED',
  DISMISSED = 'DISMISSED',
}

export enum CasePriority {
  LOW = 'LOW',
  MEDIUM = 'MEDIUM',
  HIGH = 'HIGH',
  URGENT = 'URGENT',
}

export interface ISupportCase extends Document {
  caseNumber: string;
  reporterId: mongoose.Types.ObjectId;
  reportedUserId?: mongoose.Types.ObjectId;
  rideId?: mongoose.Types.ObjectId;
  bookingId?: mongoose.Types.ObjectId;
  category: CaseCategory;
  description: string;
  evidenceUrls?: string[];
  status: CaseStatus;
  priority: CasePriority;
  assignedTo?: mongoose.Types.ObjectId;
  internalNotes?: string;
  resolutionNotes?: string;
  resolvedAt?: Date;
  resolvedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const supportCaseSchema = new Schema<ISupportCase>(
  {
    caseNumber: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    reporterId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    reportedUserId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      index: true,
    },
    rideId: {
      type: Schema.Types.ObjectId,
      ref: 'Ride',
      index: true,
    },
    bookingId: {
      type: Schema.Types.ObjectId,
      ref: 'Booking',
      index: true,
    },
    category: {
      type: String,
      enum: Object.values(CaseCategory),
      required: true,
      index: true,
    },
    description: {
      type: String,
      required: true,
      maxlength: 2000,
      trim: true,
    },
    evidenceUrls: {
      type: [String],
      default: [],
    },
    status: {
      type: String,
      enum: Object.values(CaseStatus),
      default: CaseStatus.OPEN,
      index: true,
    },
    priority: {
      type: String,
      enum: Object.values(CasePriority),
      default: CasePriority.MEDIUM,
      index: true,
    },
    assignedTo: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      index: true,
    },
    internalNotes: {
      type: String,
      maxlength: 2000,
    },
    resolutionNotes: {
      type: String,
      maxlength: 2000,
    },
    resolvedAt: {
      type: Date,
    },
    resolvedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    timestamps: true,
  }
);

export const SupportCase = mongoose.model<ISupportCase>('SupportCase', supportCaseSchema);
