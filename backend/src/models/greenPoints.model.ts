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
greenPointsSchema.index({ createdAt: 1 });
greenPointsSchema.index(
  { rideId: 1, userId: 1, reason: 1 },
  { unique: true, partialFilterExpression: { rideId: { $type: 'objectId' } } }
);

export const GreenPoints = mongoose.model<IGreenPoints>('GreenPoints', greenPointsSchema);

/**
 * Per-user running balance. Updated ONLY with an atomic $inc so concurrent awards for the same
 * user (on different rides) can never overwrite each other. Ledger rows copy the post-increment
 * value into `currentBalance`.
 */
export interface IGreenPointsBalance extends Document {
  userId: mongoose.Types.ObjectId;
  balance: number;
  createdAt: Date;
  updatedAt: Date;
}

const greenPointsBalanceSchema: Schema<IGreenPointsBalance> = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    balance: { type: Number, required: true, default: 0, min: 0 },
  },
  { timestamps: true }
);

export const GreenPointsBalance =
  (mongoose.models.GreenPointsBalance as mongoose.Model<IGreenPointsBalance>) ||
  mongoose.model<IGreenPointsBalance>('GreenPointsBalance', greenPointsBalanceSchema);
