import mongoose, { Schema, Document } from 'mongoose';

/**
 * AchievementCategory Enum
 */
export enum AchievementCategory {
  ECO_WARRIOR = 'eco_warrior',
  FREQUENT_RIDER = 'frequent_rider',
  TOP_DRIVER = 'top_driver',
  COMMUNITY_CHAMPION = 'community_champion',
}

/**
 * IAchievement Interface
 * Gamification badges and milestone rewards.
 */
export interface IAchievement extends Document {
  title: string;
  description: string;
  badgeImage: string;
  greenPointsRequired: number;
  rideRequirement: number;
  category: AchievementCategory;
  unlockedUsers: mongoose.Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

const achievementSchema: Schema<IAchievement> = new Schema(
  {
    title: {
      type: String,
      required: [true, 'Achievement title is required'],
      unique: true,
      trim: true,
      index: true,
    },
    description: {
      type: String,
      required: [true, 'Description is required'],
      trim: true,
    },
    badgeImage: {
      type: String,
      default: '',
    },
    greenPointsRequired: {
      type: Number,
      default: 0,
      min: 0,
      index: true,
    },
    rideRequirement: {
      type: Number,
      default: 0,
      min: 0,
    },
    category: {
      type: String,
      enum: Object.values(AchievementCategory),
      default: AchievementCategory.ECO_WARRIOR,
      index: true,
    },
    unlockedUsers: [
      {
        type: Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
  },
  {
    timestamps: true,
  }
);

export const Achievement = mongoose.model<IAchievement>('Achievement', achievementSchema);
