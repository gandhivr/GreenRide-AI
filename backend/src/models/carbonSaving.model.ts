import mongoose, { Schema, Document } from 'mongoose';

/**
 * ICarbonSaving Interface
 * Quantified sustainability impact records per user per ride.
 */
export interface ICarbonSaving extends Document {
  userId: mongoose.Types.ObjectId;
  rideId: mongoose.Types.ObjectId;
  carbonSaved: number; // in kg CO2
  fuelSaved: number; // in Liters
  treesEquivalent: number;
  createdAt: Date;
  updatedAt: Date;
}

const carbonSavingSchema: Schema<ICarbonSaving> = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ID is required'],
      index: true,
    },
    rideId: {
      type: Schema.Types.ObjectId,
      ref: 'Ride',
      required: [true, 'Ride ID is required'],
      index: true,
    },
    carbonSaved: {
      type: Number,
      required: [true, 'Carbon saved (kg CO2) is required'],
      min: 0,
    },
    fuelSaved: {
      type: Number,
      required: [true, 'Fuel saved (Liters) is required'],
      min: 0,
    },
    treesEquivalent: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
  }
);

carbonSavingSchema.index({ userId: 1, createdAt: -1 });
carbonSavingSchema.index({ createdAt: 1 });
carbonSavingSchema.index({ rideId: 1, userId: 1 }, { unique: true });

export const CarbonSaving = mongoose.model<ICarbonSaving>('CarbonSaving', carbonSavingSchema);
