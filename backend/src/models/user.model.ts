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
 * AdminRole Enum
 * Granular RBAC sub-roles for administrator accounts in GreenRide AI.
 */
export enum AdminRole {
  SYSTEM_ADMIN = 'system_admin',
  VERIFICATION_REVIEWER = 'verification_reviewer',
  SAFETY_OPERATOR = 'safety_operator',
  SUPPORT_OPERATOR = 'support_operator',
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
  adminRole?: AdminRole;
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
  /**
   * Student-ID (roster) verification, separate from email verification (isVerified). roster_verified:
   * the card matched an independent roster record; admin_verified: a reviewer approved it.
   */
  studentVerification?: {
    status: 'none' | 'pending' | 'roster_verified' | 'admin_verified' | 'rejected';
    rosterRecordId?: mongoose.Types.ObjectId;
    reviewedBy?: mongoose.Types.ObjectId;
    reason?: string;
    at?: Date;
  };
  /**
   * M5: which campuses this person is confirmed to belong to. `verified` comes ONLY from a roster record
   * that carries an institute (source 'roster') or from a reviewer assignment with a reason (source
   * 'admin', audited) - never from an LJ e-mail address, universityName or a driver's free-text college.
   * A missing value means `unassigned`.
   */
  affiliation?: {
    status: 'unassigned' | 'pending' | 'verified';
    instituteCode?: string;
    campusIds: string[];
    source?: 'roster' | 'admin';
    rosterRecordId?: mongoose.Types.ObjectId;
    reviewedBy?: mongoose.Types.ObjectId;
    reason?: string;
    at?: Date;
    /** The last gate this person tried to use without permission (the reviewer queue shows it). */
    requested?: {
      campusId?: string;
      gateId?: string;
      instituteCode?: string;
      via?: string;
      at?: Date;
    };
  };
  refreshToken?: string;
  otp?: string;
  /** What the pending one-time code may be used for (codes are stored as a keyed hash). */
  otpPurpose?: 'signup' | 'reset';
  otpExpiresAt?: Date;
  otpLastSentAt?: Date;
  otpAttempts?: number;
  otpLockoutUntil?: Date;
  mfaEnabled?: boolean;
  mfaSecret?: string;
  mfaRecoveryCodes?: string[];
  mfaAttempts?: number;
  mfaLockoutUntil?: Date;
  /** Enrolment in progress: sealed secret + salted recovery-code hashes, active only once confirmed. */
  mfaPendingSecret?: string;
  mfaPendingRecoveryCodes?: string[];
  /** Last accepted TOTP time step; a code from that step or earlier is a replay. */
  mfaLastUsedStep?: number;
  tokenVersion?: number;
  sessionsRevokedAt?: Date;
  bio?: string;
  emergencyContact?: {
    name: string;
    phone: string;
    relationship: string;
    verified?: boolean;
  };
  notificationPreferences?: {
    channels: {
      inApp: boolean;
      email: boolean;
      sms: boolean;
    };
    categories: {
      rideUpdates: boolean;
      commuteAlerts: boolean;
      safetyAlerts: boolean;
      systemAnnouncements: boolean;
    };
  };
  uiPreferences?: {
    theme: 'system' | 'light' | 'dark';
    highContrast: boolean;
    reducedMotion: boolean;
  };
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
    adminRole: {
      type: String,
      enum: Object.values(AdminRole),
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
    studentVerification: {
      status: { type: String, enum: ['none', 'pending', 'roster_verified', 'admin_verified', 'rejected'], default: 'none' },
      rosterRecordId: { type: Schema.Types.ObjectId, ref: 'StudentMaster' },
      reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
      reason: { type: String },
      at: { type: Date },
    },
    affiliation: {
      type: new Schema(
        {
          status: { type: String, enum: ['unassigned', 'pending', 'verified'], default: 'unassigned' },
          instituteCode: { type: String, trim: true, uppercase: true },
          campusIds: { type: [String], default: [] },
          source: { type: String, enum: ['roster', 'admin'] },
          rosterRecordId: { type: Schema.Types.ObjectId, ref: 'StudentMaster' },
          reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
          reason: { type: String, trim: true, maxlength: 500 },
          at: { type: Date },
          requested: {
            type: new Schema(
              {
                campusId: { type: String },
                gateId: { type: String },
                instituteCode: { type: String },
                via: { type: String },
                at: { type: Date },
              },
              { _id: false }
            ),
            default: undefined,
          },
        },
        { _id: false }
      ),
      default: undefined,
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
    otpPurpose: {
      type: String,
      enum: ['signup', 'reset'],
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
    mfaEnabled: {
      type: Boolean,
      default: false,
    },
    mfaSecret: {
      type: String,
      select: false,
    },
    mfaRecoveryCodes: {
      type: [String],
      select: false,
    },
    mfaAttempts: {
      type: Number,
      default: 0,
      select: false,
    },
    mfaLockoutUntil: {
      type: Date,
      select: false,
    },
    mfaPendingSecret: {
      type: String,
      select: false,
    },
    mfaPendingRecoveryCodes: {
      type: [String],
      default: undefined,
      select: false,
    },
    mfaLastUsedStep: {
      type: Number,
      select: false,
    },
    tokenVersion: {
      type: Number,
      default: 0,
    },
    sessionsRevokedAt: {
      type: Date,
    },
    bio: {
      type: String,
      default: '',
      maxlength: 500,
    },
    emergencyContact: {
      name: { type: String, default: '' },
      phone: { type: String, default: '' },
      relationship: { type: String, default: '' },
      verified: { type: Boolean, default: false },
    },
    notificationPreferences: {
      channels: {
        inApp: { type: Boolean, default: true },
        email: { type: Boolean, default: true },
        sms: { type: Boolean, default: false },
      },
      categories: {
        rideUpdates: { type: Boolean, default: true },
        commuteAlerts: { type: Boolean, default: true },
        safetyAlerts: { type: Boolean, default: true },
        systemAnnouncements: { type: Boolean, default: true },
      },
    },
    uiPreferences: {
      theme: { type: String, enum: ['system', 'light', 'dark'], default: 'system' },
      highContrast: { type: Boolean, default: false },
      reducedMotion: { type: Boolean, default: false },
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

// M5: the reviewer queue lists pending affiliations.
userSchema.index({ 'affiliation.status': 1 });

export const User = mongoose.model<IUser>('User', userSchema);
