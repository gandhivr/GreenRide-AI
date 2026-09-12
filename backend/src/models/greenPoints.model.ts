import mongoose, { Schema, Document } from 'mongoose';

/**
 * GreenPointReason Enum
 */
export enum GreenPointReason {
  RIDE_COMPLETED = 'ride_completed',
  REFERRAL = 'referral',
  ACHIEVEMENT_UNLOCKED = 'achievement_unlocked',
  REDEEMED_REWARD = 'redeemed_reward',
}

/**
 * IGreenPoints Interface
 * Transaction ledger for earned and redeemed eco-credits.
 */
export interface IGreenPoints extends Document {
  userId: mongoose.Types.ObjectId;
  earnedPoints: number;
  spentPoints: number;
  currentBalance: number;
  reason: GreenPointReason;
  rideId?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const greenPointsSchema: Schema<IGreenPoints> = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ID is required'],
      index: true,
    },
    earnedPoints: {
      type: Number,
      default: 0,
      min: 0,
    },
    spentPoints: {
      type: Number,
      default: 0,
      min: 0,
    },
    currentBalance: {
      type: Number,
      required: true,
      min: 0,
    },
    reason: {
      type: String,
      enum: Object.values(GreenPointReason),
      required: [true, 'Reason for points transaction is required'],
    },
    rideId: {
      type: Schema.Types.ObjectId,
      ref: 'Ride',
    },
  },
  {
    timestamps: true,
  }
);

greenPointsSchema.index({ userId: 1, createdAt: -1 });
greenPointsSchema.index(
  { rideId: 1, userId: 1, reason: 1 },
  { unique: true, partialFilterExpression: { rideId: { $type: 'objectId' } } }
);

export const GreenPoints = mongoose.model<IGreenPoints>('GreenPoints', greenPointsSchema);
