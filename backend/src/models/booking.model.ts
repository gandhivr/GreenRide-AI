import mongoose, { Schema, Document } from 'mongoose';

/**
 * BookingStatus Enum
 */
export enum BookingStatus {
  CONFIRMED = 'confirmed',
  ONGOING = 'ongoing',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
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
  rideOTP: string;
  OTPVerified: boolean;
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
    rideOTP: {
      type: String,
      required: [true, 'Ride OTP is required'],
      trim: true,
    },
    OTPVerified: {
      type: Boolean,
      default: false,
      index: true,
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

// Compound Unique Index: A passenger can have only one active booking per ride
bookingSchema.index({ rideId: 1, passengerId: 1 }, { unique: true });
bookingSchema.index({ driverId: 1, bookingStatus: 1 });
bookingSchema.index({ passengerId: 1, bookingStatus: 1 });

export const Booking = mongoose.model<IBooking>('Booking', bookingSchema);
