import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { User } from './src/models/user.model.js';
import { StudentMaster } from './src/models/studentMaster.model.js';
import { Notification } from './src/models/notification.model.js';

dotenv.config();

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/greenride_db';

async function dumpDatabase() {
  try {
    await mongoose.connect(MONGO_URI);
    console.log('=== DATABASE DUMP START ===');

    console.log('\n--- 1. USERS COLLECTION ---');
    const users = await User.find({}, '-password -refreshToken').lean();
    console.dir(users, { depth: null });

    console.log('\n--- 2. STUDENT MASTER COLLECTION ---');
    const masters = await StudentMaster.find({}).lean();
    console.dir(masters, { depth: null });

    console.log('\n--- 3. NOTIFICATIONS COLLECTION ---');
    const notifs = await Notification.find({}).lean();
    console.dir(notifs, { depth: null });

    console.log('\n=== DATABASE DUMP END ===');
    process.exit(0);
  } catch (error) {
    console.error('Error dumping database:', error);
    process.exit(1);
  }
}

dumpDatabase();
