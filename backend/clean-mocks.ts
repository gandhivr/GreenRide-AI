import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { StudentMaster } from './src/models/studentMaster.model.js';

dotenv.config();

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/greenride_db';

async function cleanMocks() {
  if (process.env.NODE_ENV === 'production' || MONGO_URI.includes('mongodb+srv')) {
    console.error('❌ SAFETY BLOCK: Destructive database scripts cannot be executed in production or against Atlas URIs.');
    process.exit(1);
  }

  try {
    await mongoose.connect(MONGO_URI);
    const mockIds = ['2024CS101', '2024CS102', '2024CS103', '2024CS104', '2024CS105', '20261813'];
    const res = await StudentMaster.deleteMany({ enrollmentNumber: { $in: mockIds } });
    console.log(`Deleted ${res.deletedCount} legacy mock record(s).`);

    const finalCount = await StudentMaster.countDocuments({});
    console.log(`\n🎉 Total Official LJ University Student Records in StudentMaster: ${finalCount}`);

    process.exit(0);
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}

cleanMocks();
