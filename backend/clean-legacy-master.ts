import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { StudentMaster } from './src/models/studentMaster.model.js';

dotenv.config();

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/greenride_db';

async function cleanLegacy() {
  if (process.env.NODE_ENV === 'production' || MONGO_URI.includes('mongodb+srv')) {
    console.error('❌ SAFETY BLOCK: Destructive database scripts cannot be executed in production or against Atlas URIs.');
    process.exit(1);
  }

  try {
    await mongoose.connect(MONGO_URI);
    const res = await StudentMaster.deleteMany({ enrollmentNumber: '20261813' });
    console.log(`Deleted ${res.deletedCount} legacy entry(ies) with enrollment 20261813.`);
    process.exit(0);
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}

cleanLegacy();
