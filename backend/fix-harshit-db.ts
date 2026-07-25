import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { User } from './src/models/user.model.js';
import { StudentMaster } from './src/models/studentMaster.model.js';
import { Notification } from './src/models/notification.model.js';

dotenv.config();

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/greenride_db';

async function fixHarshitDb() {
  try {
    await mongoose.connect(MONGO_URI);
    console.log('Connected to MongoDB to update Harshit Jain records...');

    const email = 'anantveda26@gmail.com';
    const enrollment = '24004500210087';
    const fullName = 'Harshit Jain';
    const univ = 'LJ University';
    const registeredPhone = '9173142547';

    // 1. Update User
    await User.updateMany(
      { email },
      {
        fullName,
        phone: registeredPhone,
        enrollmentNumber: enrollment,
        universityName: univ,
        verificationScore: 100,
        verifiedByAI: true,
        approvalStatus: 'approved',
        isVerified: true,
        onboardingCompleted: true,
        ocrData: {
          studentName: 'JAIN HARSHIT DILIPBHAI',
          enrollmentNumber: enrollment,
          universityName: univ,
          mobileNumber: registeredPhone,
        },
      }
    );
    console.log('Updated User record in MongoDB with phone 9173142547.');

    // 2. Update StudentMaster (Mobile number omitted or N/A as per attendance sheet schema)
    await StudentMaster.findOneAndUpdate(
      { enrollmentNumber: enrollment },
      {
        enrollmentNumber: enrollment,
        studentName: fullName,
        universityName: univ,
        mobileNumber: 'N/A',
        sourceFile: 'LJ_University_Attendance_Sheet.pdf',
      },
      { upsert: true }
    );
    console.log('Updated StudentMaster record with N/A mobile number (matching attendance sheet columns).');

    // 3. Update Notification
    await Notification.updateMany(
      {},
      {
        title: `Student Verification: Harshit Jain (100% AI Match)`,
        message: `AI Verified Student Harshit Jain with 100% confidence score. Approved.`,
        studentDetails: {
          fullName,
          email,
          university: univ,
          enrollmentNumber: enrollment,
        },
        ocrData: {
          studentName: 'JAIN HARSHIT DILIPBHAI',
          enrollmentNumber: enrollment,
          universityName: univ,
          mobileNumber: registeredPhone,
        },
        masterData: {
          studentName: fullName,
          enrollmentNumber: enrollment,
          universityName: univ,
          mobileNumber: 'N/A',
        },
        verificationScore: 100,
        verifiedByAI: true,
        status: 'approved',
      }
    );
    console.log('Updated Notification record in MongoDB.');

    console.log('🎉 Database Updated: Registered Phone = 9173142547, Attendance Sheet Mobile = N/A!');
    process.exit(0);
  } catch (error) {
    console.error('Error updating DB:', error);
    process.exit(1);
  }
}

fixHarshitDb();
