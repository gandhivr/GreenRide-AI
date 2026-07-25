import mongoose, { Schema, Document } from 'mongoose';

export interface INotification extends Document {
  userId: mongoose.Types.ObjectId;
  type: 'STUDENT_VERIFICATION' | 'DRIVER_VERIFICATION' | 'SYSTEM';
  title: string;
  message: string;
  studentDetails: {
    fullName: string;
    email: string;
    university: string;
    enrollmentNumber?: string;
  };
  idCardImages: {
    front: string;
    back: string;
  };
  ocrData: {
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
  verificationScore: number;
  verifiedByAI: boolean;
  status: 'pending' | 'approved' | 'rejected';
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
      enum: ['STUDENT_VERIFICATION', 'DRIVER_VERIFICATION', 'SYSTEM'],
      default: 'STUDENT_VERIFICATION',
    },
    title: {
      type: String,
      required: true,
    },
    message: {
      type: String,
      required: true,
    },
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
      enum: ['pending', 'approved', 'rejected'],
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

export const Notification = mongoose.model<INotification>('Notification', notificationSchema);
