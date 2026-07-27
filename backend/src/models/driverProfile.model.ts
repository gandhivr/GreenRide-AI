import mongoose, { Schema, Document } from 'mongoose';

/**
 * DriverStatus Enum
 */
export enum DriverStatus {
  OFFLINE = 'offline',
  ONLINE = 'online',
  ON_TRIP = 'on_trip',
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
