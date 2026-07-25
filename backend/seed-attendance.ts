import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { StudentMaster } from './src/models/studentMaster.model.js';

dotenv.config();

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/greenride_db';

async function seedAttendance() {
  try {
    await mongoose.connect(MONGO_URI);
    console.log('Connected to MongoDB for Seeding LJ University StudentMaster...');

    const records = [
      {
        enrollmentNumber: '24004500210087',
        studentName: 'Harshit Jain',
        universityName: 'LJ University',
        mobileNumber: '7383663417',
        sourceFile: 'LJ_University_Master_Sheet.pdf',
      },
      {
        enrollmentNumber: '24004500210088',
        studentName: 'Rutvik Patel',
        universityName: 'LJ University',
        mobileNumber: '9876543210',
        sourceFile: 'LJ_University_Master_Sheet.pdf',
      },
      {
        enrollmentNumber: '24004500210089',
        studentName: 'Dev Shah',
        universityName: 'LJ University',
        mobileNumber: '9876543211',
        sourceFile: 'LJ_University_Master_Sheet.pdf',
      },
      {
        enrollmentNumber: '2024CS101',
        studentName: 'Ananya Iyer',
        universityName: 'LJ University',
        mobileNumber: '9876543212',
        sourceFile: 'LJ_University_Master_Sheet.pdf',
      },
    ];

    for (const r of records) {
      await StudentMaster.findOneAndUpdate(
        { enrollmentNumber: r.enrollmentNumber },
        r,
        { upsert: true, new: true }
      );
    }

    console.log('🎉 LJ University StudentMaster Seeded Successfully!');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error seeding attendance:', error);
    process.exit(1);
  }
}

seedAttendance();
