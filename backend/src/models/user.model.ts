import mongoose, { Schema, Document } from 'mongoose';
import bcrypt from 'bcrypt';

/**
 * UserRole Enum
 * Represents the primary authorization role of a user in GreenRide AI.
 */
export enum UserRole {
  STUDENT = 'Student',
  DRIVER = 'Driver',
  ADMIN = 'Admin',
}

/**
 * AccountStatus Enum
 * Tracks administrative lifecycle state of a user account.
 */
export enum AccountStatus {
  ACTIVE = 'active',
  SUSPENDED = 'suspended',
  BLOCKED = 'blocked',
  // Retained for backwards compatibility with existing records.
  DEACTIVATED = 'deactivated',
}

export type ApprovalStatus = 'pending' | 'approved' | 'rejected';

/**
 * IUser Interface
 * Comprehensive user document definition retaining all Phase 1 auth fields.
 */
export interface IUser extends Document {
  fullName: string;
  email: string;
  phone?: string;
  password?: string;
  role: UserRole;
  isVerified: boolean;
  studentIdUploaded: boolean;
  vehicleUploaded: boolean;
  approvalStatus: ApprovalStatus;
  onboardingCompleted: boolean;
  profileImage?: string;
  accountStatus: AccountStatus;
  enrollmentNumber?: string;
  universityName?: string;
  idCardFront?: string;
  idCardBack?: string;
  ocrData?: Record<string, any>;
  verificationScore?: number;
  verifiedByAI?: boolean;
  refreshToken?: string;
  otp?: string;
  otpExpiresAt?: Date;
  otpLastSentAt?: Date;
  otpAttempts?: number;
  otpLockoutUntil?: Date;
  createdAt: Date;
  updatedAt: Date;
  comparePassword(candidatePassword: string): Promise<boolean>;
}

const userSchema: Schema<IUser> = new Schema(
  {
    fullName: {
      type: String,
      required: [true, 'Full name is required'],
      trim: true,
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    phone: {
      type: String,
      default: '',
      index: true,
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      select: false,
    },
    role: {
      type: String,
      enum: Object.values(UserRole),
      default: UserRole.STUDENT,
      index: true,
    },
    isVerified: {
      type: Boolean,
      default: false,
    },
    studentIdUploaded: {
      type: Boolean,
      default: false,
    },
    vehicleUploaded: {
      type: Boolean,
      default: false,
    },
    approvalStatus: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending',
      index: true,
    },
    onboardingCompleted: {
      type: Boolean,
      default: false,
    },
    profileImage: {
      type: String,
      default: '',
    },
    accountStatus: {
      type: String,
      enum: Object.values(AccountStatus),
      default: AccountStatus.ACTIVE,
      index: true,
    },
    enrollmentNumber: {
      type: String,
      default: '',
    },
    universityName: {
      type: String,
      default: '',
    },
    idCardFront: {
      type: String,
      default: '',
    },
    idCardBack: {
      type: String,
      default: '',
    },
    ocrData: {
      type: Schema.Types.Mixed,
      default: {},
    },
    verificationScore: {
      type: Number,
      default: 0,
    },
    verifiedByAI: {
      type: Boolean,
      default: false,
    },
    refreshToken: {
      type: String,
      select: false,
    },
    otp: {
      type: String,
      select: false,
    },
    otpExpiresAt: {
      type: Date,
      select: false,
    },
    otpLastSentAt: {
      type: Date,
      select: false,
    },
    otpAttempts: {
      type: Number,
      default: 0,
      select: false,
    },
    otpLockoutUntil: {
      type: Date,
      select: false,
    },
  },
  {
    timestamps: true,
  }
);

userSchema.pre<IUser>('save', async function (next) {
  if (!this.isModified('password')) {
    return next();
  }
  try {
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password!, salt);
    next();
  } catch (error) {
    next(error as Error);
  }
});

userSchema.methods.comparePassword = async function (
  candidatePassword: string
): Promise<boolean> {
  return bcrypt.compare(candidatePassword, this.password!);
};

export const User = mongoose.model<IUser>('User', userSchema);
