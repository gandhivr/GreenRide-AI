import mongoose from 'mongoose';
import { env } from './env.js';
import { logger } from './logger.js';
import { StudentMaster } from '../models/studentMaster.model.js';
import { ALL_LJ_STUDENTS } from '../data/ljStudents.data.js';

export const connectDB = async (): Promise<void> => {
  const maxRetries = 5;
  const retryIntervalMs = 2000;
  let uri = env.MONGO_URI;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const conn = await mongoose.connect(uri);
      logger.info(`MongoDB Connected: ${conn.connection.host}`);

      // Auto-seed StudentMaster if records count is low (e.g. initial setup or collaborator DB)
      const count = await StudentMaster.countDocuments({});
      if (count < 50) {
        logger.info(`[Auto-Seed] Populating ${ALL_LJ_STUDENTS.length} official LJ University master student records into MongoDB...`);
        for (const st of ALL_LJ_STUDENTS) {
          await StudentMaster.findOneAndUpdate(
            { enrollmentNumber: st.enrollmentNumber },
            {
              enrollmentNumber: st.enrollmentNumber,
              studentName: st.studentName,
              universityName: st.universityName,
              mobileNumber: st.mobileNumber,
              sourceFile: 'SEM-4-FINAL ATTENDNACE SUMMERY-TILL-22.04.2026.pdf',
            },
            { upsert: true, new: true }
          );
        }
        const newCount = await StudentMaster.countDocuments({});
        logger.info(`[Auto-Seed Complete] StudentMaster total records now: ${newCount}`);
      }
      return;
    } catch (error) {
      const errMsg = (error as Error).message;
      logger.warn(`[Attempt ${attempt}/${maxRetries}] MongoDB connection failed: ${errMsg}`);

      // Fallback from localhost to 127.0.0.1 on connection refused
      if (uri.includes('localhost')) {
        uri = uri.replace('localhost', '127.0.0.1');
        logger.info(`Retrying with IPv4 address: ${uri}`);
      }

      if (attempt === maxRetries) {
        logger.error(`Error connecting to MongoDB after ${maxRetries} attempts: ${errMsg}`);
        process.exit(1);
      }

      await new Promise((resolve) => setTimeout(resolve, retryIntervalMs));
    }
  }
};
