import mongoose, { Schema, Document } from 'mongoose';

export interface IStudentMaster extends Document {
  enrollmentNumber: string;
  studentName: string;
  universityName: string;
  mobileNumber?: string;
  sourceFile?: string;
  /** M5: the institute this student belongs to (a known code from config/campus.ts), when the roster says so. */
  instituteCode?: string;
  createdAt: Date;
  updatedAt: Date;
}

const studentMasterSchema: Schema<IStudentMaster> = new Schema(
  {
    enrollmentNumber: {
      type: String,
      required: [true, 'Enrollment number is required'],
      unique: true,
      uppercase: true,
      trim: true,
      index: true,
    },
    studentName: {
      type: String,
      required: [true, 'Student name is required'],
      trim: true,
    },
    universityName: {
      type: String,
      required: [true, 'University name is required'],
      trim: true,
    },
    mobileNumber: {
      type: String,
      trim: true,
      default: '',
    },
    sourceFile: {
      type: String,
      default: 'Manual Import',
    },
    instituteCode: {
      type: String,
      trim: true,
      uppercase: true,
      index: { sparse: true },
    },
  },
  {
    timestamps: true,
  }
);

export const StudentMaster = mongoose.model<IStudentMaster>('StudentMaster', studentMasterSchema);
