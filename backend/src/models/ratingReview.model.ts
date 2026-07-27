import mongoose, { Schema, Document } from 'mongoose';

/**
 * IRatingReview Interface
 * Post-ride driver rating and passenger feedback model.
 */
export interface IRatingReview extends Document {
  rideId: mongoose.Types.ObjectId;
  driverId: mongoose.Types.ObjectId;
  driverProfileId?: mongoose.Types.ObjectId;
  passengerId: mongoose.Types.ObjectId;
  rating: number; // 1 to 5 stars
  review: string;
  tags: string[];
  createdAt: Date;
  updatedAt: Date;
}

const ratingReviewSchema: Schema<IRatingReview> = new Schema(
  {
    rideId: {
      type: Schema.Types.ObjectId,
      ref: 'Ride',
      required: [true, 'Ride ID is required'],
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
    passengerId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Passenger User ID is required'],
      index: true,
    },
    rating: {
      type: Number,
      required: [true, 'Rating (1-5) is required'],
      min: 1,
      max: 5,
    },
    review: {
      type: String,
      default: '',
      trim: true,
    },
    tags: {
      type: [String],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

// Compound Unique Index: A passenger can review a specific ride only once
ratingReviewSchema.index({ rideId: 1, passengerId: 1 }, { unique: true });
ratingReviewSchema.index({ driverId: 1, rating: -1 });

export const RatingReview = mongoose.model<IRatingReview>('RatingReview', ratingReviewSchema);
