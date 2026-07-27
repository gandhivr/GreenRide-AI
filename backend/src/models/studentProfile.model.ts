import mongoose, { Schema, Document } from 'mongoose';

/**
 * VerificationStatus Enum for Student Profile
 */
export enum StudentVerificationStatus {
  PENDING = 'pending',
  VERIFIED = 'verified',
  REJECTED = 'rejected',
}

export interface IEmergencyContact {
  name: string;
  phone: string;
  relationship: string;
}

/**
 * IStudentProfile Interface
 * Student profile details linked 1-to-1 with User.
 */
export interface IStudentProfile extends Document {
  userId: mongoose.Types.ObjectId;
  studentId: string;
  department: string;
  semester: number;
  collegeEmail: string;
  verificationStatus: StudentVerificationStatus;
  greenPoints: number;
  trustScore: number;
  emergencyContacts: IEmergencyContact[];
  achievements: mongoose.Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

const emergencyContactSchema = new Schema<IEmergencyContact>(
  {
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    relationship: { type: String, required: true, trim: true },
  },
  { _id: false }
);

const studentProfileSchema: Schema<IStudentProfile> = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ID is required'],
      unique: true,
      index: true,
    },
    studentId: {
      type: String,
      required: [true, 'Student ID / Enrollment Number is required'],
      unique: true,
      trim: true,
      uppercase: true,
      index: true,
    },
    department: {
      type: String,
      default: '',
      trim: true,
    },
    semester: {
      type: Number,
      default: 1,
      min: 1,
      max: 10,
    },
    collegeEmail: {
      type: String,
      default: '',
      lowercase: true,
      trim: true,
    },
    verificationStatus: {
      type: String,
      enum: Object.values(StudentVerificationStatus),
      default: StudentVerificationStatus.PENDING,
      index: true,
    },
    greenPoints: {
      type: Number,
      default: 0,
      min: 0,
      index: true,
    },
    trustScore: {
      type: Number,
      default: 5.0,
      min: 0,
      max: 5.0,
    },
    emergencyContacts: {
      type: [emergencyContactSchema],
      default: [],
    },
    achievements: [
      {
        type: Schema.Types.ObjectId,
        ref: 'Achievement',
      },
    ],
  },
  {
    timestamps: true,
  }
);

export const StudentProfile = mongoose.model<IStudentProfile>('StudentProfile', studentProfileSchema);
