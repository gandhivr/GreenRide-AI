import mongoose, { Schema, Document } from 'mongoose';

/**
 * DriverStatus Enum
 */
export enum DriverStatus {
  OFFLINE = 'offline',
  ONLINE = 'online',
  ON_TRIP = 'on_trip',
}

export enum DriverStudentVerificationStatus {
  STUDENT_VERIFIED = 'STUDENT_VERIFIED',
  STUDENT_PENDING = 'STUDENT_PENDING',
  STUDENT_MANUAL_REVIEW = 'STUDENT_MANUAL_REVIEW',
  STUDENT_REJECTED = 'STUDENT_REJECTED',
}

export enum LicenseVerificationStatus {
  PENDING = 'PENDING',
  VALID = 'VALID',
  EXPIRED = 'EXPIRED',
  INVALID = 'INVALID',
}

export enum VerificationLifecycleStatus {
  PENDING_DOCUMENTS = 'PENDING_DOCUMENTS',
  OCR_PROCESSING = 'OCR_PROCESSING',
  DETAILS_CONFIRMATION = 'DETAILS_CONFIRMATION',
  UNDER_REVIEW = 'UNDER_REVIEW',
  VERIFIED = 'VERIFIED',
  MANUAL_REVIEW = 'MANUAL_REVIEW',
  REJECTED = 'REJECTED',
  LICENSE_EXPIRED = 'LICENSE_EXPIRED',
  STUDENT_VERIFICATION_FAILED = 'STUDENT_VERIFICATION_FAILED',
  DOCUMENT_VERIFICATION_FAILED = 'DOCUMENT_VERIFICATION_FAILED',
}

/**
 * IDriverProfile Interface
 * Driver profile entity linked 1-to-1 with User.
 * Serves as the primary reference for Vehicles and Rides.
 */
export interface IDriverProfile extends Document {
  userId: mongoose.Types.ObjectId;
  drivingLicenseNumber: string;
  licenseExpiry: Date;
  licensePhotoFront?: string;
  licensePhotoBack?: string;

  // Student Identity Fields
  studentId?: string;
  studentName?: string;
  college?: string;
  course?: string;
  academicYear?: string;
  studentIdCardFront?: string;
  studentIdCardBack?: string;
  studentVerificationStatus: DriverStudentVerificationStatus;
  studentMasterMatchedName?: string;
  studentMasterRecordId?: mongoose.Types.ObjectId;

  // Driving License Detail Fields
  licenseName?: string;
  validFrom?: Date;
  validUntil?: Date;
  vehicleClass?: string;
  licenseVerificationStatus: LicenseVerificationStatus;

  /**
   * What OCR read from the current photos, never what the driver typed. Automatic approval compares the
   * confirmed details with these. Not selected by default, so no response carries them.
   */
  studentIdReading?: { number?: string; name?: string };
  licenseReading?: { number?: string; name?: string; validUntil?: Date };

  // Verification Lifecycle & Risk Scoring Fields
  verificationStatus: VerificationLifecycleStatus;
  verificationScore: number;
  verificationChecks?: Record<string, boolean>;
  mismatchReasons?: string[];
  reviewedBy?: mongoose.Types.ObjectId;
  reviewedAt?: Date;
  rejectionReason?: string;
  /** Set when an ADMIN rejects the application; only an admin decision (approve / request correction) clears it. */
  adminRejectedAt?: Date;
  /** Set when an admin revokes a previously granted eligibility; cleared on reinstatement. */
  revokedAt?: Date;
  revokedBy?: mongoose.Types.ObjectId;

  vehicleVerified: boolean;
  driverStatus: DriverStatus;
  averageRating: number;
  totalTrips: number;
  totalPassengers: number;
  trustScore: number;
  createdAt: Date;
  updatedAt: Date;
}

const driverProfileSchema: Schema<IDriverProfile> = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ID is required'],
      unique: true,
      index: true,
    },
    drivingLicenseNumber: {
      type: String,
      required: [true, 'Driving license number is required'],
      unique: true,
      uppercase: true,
      trim: true,
      index: true,
    },
    licenseExpiry: {
      type: Date,
      required: [true, 'License expiry date is required'],
    },
    licensePhotoFront: {
      type: String,
      default: '',
    },
    licensePhotoBack: {
      type: String,
      default: '',
    },

    // Student ID Verification Fields
    studentId: { type: String, default: '', trim: true, uppercase: true },
    studentName: { type: String, default: '', trim: true },
    college: { type: String, default: 'LJ University', trim: true },
    course: { type: String, default: '', trim: true },
    academicYear: { type: String, default: '', trim: true },
    studentIdCardFront: { type: String, default: '' },
    studentIdCardBack: { type: String, default: '' },
    studentVerificationStatus: {
      type: String,
      enum: Object.values(DriverStudentVerificationStatus),
      default: DriverStudentVerificationStatus.STUDENT_PENDING,
    },
    studentMasterMatchedName: { type: String, default: '', trim: true },
    studentMasterRecordId: { type: Schema.Types.ObjectId, ref: 'StudentMaster' },

    // Driving License Detail Fields
    licenseName: { type: String, default: '', trim: true },
    validFrom: { type: Date },
    validUntil: { type: Date },
    vehicleClass: { type: String, default: 'LMV', trim: true, uppercase: true },
    licenseVerificationStatus: {
      type: String,
      enum: Object.values(LicenseVerificationStatus),
      default: LicenseVerificationStatus.PENDING,
    },
    studentIdReading: {
      type: new Schema({ number: String, name: String }, { _id: false }),
      select: false,
    },
    licenseReading: {
      type: new Schema({ number: String, name: String, validUntil: Date }, { _id: false }),
      select: false,
    },

    // Overall Verification State & Risk Scoring
    verificationStatus: {
      type: String,
      enum: Object.values(VerificationLifecycleStatus),
      default: VerificationLifecycleStatus.PENDING_DOCUMENTS,
      index: true,
    },
    verificationScore: { type: Number, default: 0, min: 0, max: 100 },
    verificationChecks: { type: Schema.Types.Mixed, default: {} },
    mismatchReasons: { type: [String], default: [] },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    reviewedAt: { type: Date },
    rejectionReason: { type: String, default: '' },
    adminRejectedAt: { type: Date },
    revokedAt: { type: Date, index: true },
    revokedBy: { type: Schema.Types.ObjectId, ref: 'User' },

    vehicleVerified: {
      type: Boolean,
      default: false,
      index: true,
    },
    driverStatus: {
      type: String,
      enum: Object.values(DriverStatus),
      default: DriverStatus.OFFLINE,
      index: true,
    },
    averageRating: {
      type: Number,
      default: 5.0,
      min: 0,
      max: 5.0,
    },
    totalTrips: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalPassengers: {
      type: Number,
      default: 0,
      min: 0,
    },
    trustScore: {
      type: Number,
      default: 5.0,
      min: 0,
      max: 5.0,
    },
  },
  {
    timestamps: true,
  }
);

export const DriverProfile = mongoose.model<IDriverProfile>('DriverProfile', driverProfileSchema);

