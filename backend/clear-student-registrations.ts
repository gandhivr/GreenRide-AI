import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { User } from './src/models/user.model.js';
import { Notification } from './src/models/notification.model.js';
import { StudentMaster } from './src/models/studentMaster.model.js';

dotenv.config();

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/greenride_db';

async function clearStudentRegistrations() {
  if (process.env.NODE_ENV === 'production' || MONGO_URI.includes('mongodb+srv')) {
    console.error('❌ SAFETY BLOCK: Destructive database scripts cannot be executed in production or against Atlas URIs.');
    process.exit(1);
  }

  try {
    await mongoose.connect(MONGO_URI);
    console.log('Connected to MongoDB to clear all student registration requests...');

    // 1. Delete student users
    const userRes = await User.deleteMany({ role: 'Student' });
    console.log(`Deleted ${userRes.deletedCount} Student registration user(s).`);

    // 2. Delete student verification notifications
    const notifRes = await Notification.deleteMany({ type: 'STUDENT_VERIFICATION' });
    console.log(`Deleted ${notifRes.deletedCount} Student verification audit notification(s).`);

    const masterCount = await StudentMaster.countDocuments({});
    console.log(`Master Attendance DB records preserved: ${masterCount}`);

    console.log('🎉 All student registration requests and audit alerts cleared successfully!');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error clearing student registrations:', error);
    process.exit(1);
  }
}

clearStudentRegistrations();
