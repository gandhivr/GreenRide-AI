import mongoose, { Schema, Document } from 'mongoose';

/**
 * VehicleType Enum
 */
export enum VehicleType {
  TWO_WHEELER = 'two_wheeler',
  FOUR_WHEELER = 'four_wheeler',
  EV_SCOOTER = 'ev_scooter',
  EV_CAR = 'ev_car',
}

/**
 * FuelType Enum
 */
export enum FuelType {
  ELECTRIC = 'electric',
  PETROL = 'petrol',
  DIESEL = 'diesel',
  CNG = 'cng',
}

/**
 * VehicleVerificationStatus Enum
 */
export enum VehicleVerificationStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
}

/**
 * IVehicle Interface
 * Vehicle entity linked directly to DriverProfile.
 */
export interface IVehicle extends Omit<Document, 'model'> {
  driverProfileId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  vehicleType: VehicleType;
  company: string;
  model: string;
  color: string;
  registrationNumber: string;
  seatCapacity: number;
  fuelType: FuelType;
  ownerName?: string;
  registrationDate?: Date;
  rcDocumentFront?: string;
  rcDocumentBack?: string;
  rcVerificationStatus: VehicleVerificationStatus;
  ocrData?: Record<string, any>;
  vehiclePhoto?: string;
  insuranceDocument?: string;
  insuranceExpiry?: Date;
  verificationStatus: VehicleVerificationStatus;
  createdAt: Date;
  updatedAt: Date;
}

const vehicleSchema: Schema<IVehicle> = new Schema(
  {
    driverProfileId: {
      type: Schema.Types.ObjectId,
      ref: 'DriverProfile',
      required: [true, 'DriverProfile ID is required'],
      index: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ID is required'],
      index: true,
    },
    vehicleType: {
      type: String,
      enum: Object.values(VehicleType),
      required: [true, 'Vehicle type is required'],
    },
    company: {
      type: String,
      required: [true, 'Vehicle company / brand is required'],
      trim: true,
    },
    model: {
      type: String,
      required: [true, 'Vehicle model is required'],
      trim: true,
    },
    color: {
      type: String,
      default: '',
      trim: true,
    },
    registrationNumber: {
      type: String,
      required: [true, 'Vehicle registration number is required'],
      unique: true,
      uppercase: true,
      trim: true,
      index: true,
    },
    seatCapacity: {
      type: Number,
      required: [true, 'Seat capacity is required'],
      min: 1,
      max: 8,
    },
    fuelType: {
      type: String,
      enum: Object.values(FuelType),
      required: [true, 'Fuel type is required'],
    },
    ownerName: {
      type: String,
      default: '',
      trim: true,
    },
    registrationDate: {
      type: Date,
    },
    rcDocumentFront: {
      type: String,
      default: '',
    },
    rcDocumentBack: {
      type: String,
      default: '',
    },
    rcVerificationStatus: {
      type: String,
      enum: Object.values(VehicleVerificationStatus),
      default: VehicleVerificationStatus.PENDING,
    },
    ocrData: {
      type: Schema.Types.Mixed,
      default: {},
    },
    vehiclePhoto: {
      type: String,
      default: '',
    },
    insuranceDocument: {
      type: String,
      default: '',
    },
    insuranceExpiry: {
      type: Date,
    },
    verificationStatus: {
      type: String,
      enum: Object.values(VehicleVerificationStatus),
      default: VehicleVerificationStatus.PENDING,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

export const Vehicle = mongoose.model<IVehicle>('Vehicle', vehicleSchema);

