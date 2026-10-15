import mongoose, { Schema, Document } from 'mongoose';

/**
 * BookingStatus Enum
 */
export enum BookingStatus {
  CONFIRMED = 'confirmed',
  ONGOING = 'ongoing',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
  NO_SHOW = 'no_show',
}

/**
 * IBooking Interface
 * Confirmed passenger booking reservation with OTP verification and timestamps.
 */
export interface IBooking extends Document {
  rideId: mongoose.Types.ObjectId;
  passengerId: mongoose.Types.ObjectId;
  driverId: mongoose.Types.ObjectId;
  driverProfileId?: mongoose.Types.ObjectId;
  rideRequestId?: mongoose.Types.ObjectId;
  bookingStatus: BookingStatus;
  seatNumber: number;
  seatsBooked: number;
  rideOTP?: string; // DEPRECATED: Plaintext OTP field retained only for legacy type compatibility
  rideOTPHash?: string;
  rideOTPEncrypted?: string;
  otpExpiresAt?: Date;
  otpFailedAttempts?: number;
  lastOtpGeneratedAt?: Date;
  otpVerified: boolean;
  OTPVerified: boolean; // Alias getter/setter for backward compatibility
  boardedAt?: Date;
  bookingTime: Date;
  startTime?: Date;
  endTime?: Date;
  completedTime?: Date;
  cancellationReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

const bookingSchema: Schema<IBooking> = new Schema(
  {
    rideId: {
      type: Schema.Types.ObjectId,
      ref: 'Ride',
      required: [true, 'Ride ID is required'],
      index: true,
    },
    passengerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Passenger User ID is required'],
      index: true,
    },
    driverId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Driver User ID is required'],
      index: true,
    },
    driverProfileId: {
      type: Schema.Types.ObjectId,
      ref: 'DriverProfile',
      index: true,
    },
    rideRequestId: {
      type: Schema.Types.ObjectId,
      ref: 'RideRequest',
    },
    bookingStatus: {
      type: String,
      enum: Object.values(BookingStatus),
      default: BookingStatus.CONFIRMED,
      index: true,
    },
    seatNumber: {
      type: Number,
      default: 1,
    },
    seatsBooked: { type: Number, min: 1, max: 8, default: 1, validate: Number.isInteger },
    rideOTP: {
      type: String,
      select: false,
      trim: true,
    },
    rideOTPHash: {
      type: String,
      select: false,
    },
    rideOTPEncrypted: {
      type: String,
      select: false,
    },
    otpExpiresAt: {
      type: Date,
    },
    otpFailedAttempts: {
      type: Number,
      default: 0,
    },
    lastOtpGeneratedAt: {
      type: Date,
    },
    otpVerified: {
      type: Boolean,
      default: false,
      index: true,
    },
    boardedAt: {
      type: Date,
    },
    bookingTime: {
      type: Date,
      default: Date.now,
    },
    startTime: {
      type: Date,
    },
    endTime: {
      type: Date,
    },
    completedTime: {
      type: Date,
    },
    cancellationReason: {
      type: String,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

// Virtual alias for backward compatibility with legacy code accessing OTPVerified
bookingSchema.virtual('OTPVerified')
  .get(function (this: IBooking) { return this.otpVerified; })
  .set(function (this: IBooking, val: boolean) { this.otpVerified = val; });

// Preserve the existing one-booking-per-passenger/ride lifetime constraint.
bookingSchema.index({ rideId: 1, passengerId: 1 }, { unique: true });
bookingSchema.index({ rideRequestId: 1 }, { unique: true, partialFilterExpression: { rideRequestId: { $type: 'objectId' } } });
bookingSchema.index({ driverId: 1, bookingStatus: 1 });
bookingSchema.index({ passengerId: 1, bookingStatus: 1 });

export const Booking = mongoose.model<IBooking>('Booking', bookingSchema);
