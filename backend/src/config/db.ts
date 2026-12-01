import mongoose from 'mongoose';
import { env } from './env.js';
import { logger } from './logger.js';
import { StudentMaster } from '../models/studentMaster.model.js';
import { ALL_LJ_STUDENTS } from '../data/ljStudents.data.js';
import { isDemoSeedAllowed } from '../utils/demoSeedGuard.js';
import { safeNormalizeAdminRoles } from '../services/adminRoleNormalization.service.js';
import { lockPublicDemoAccounts, promoteConfiguredAdmins } from '../services/demoAccountLockdown.service.js';

export const connectDB = async (): Promise<void> => {
  const maxRetries = 5;
  const retryIntervalMs = 2000;
  let uri = env.MONGO_URI;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const conn = await mongoose.connect(uri);
      logger.info(`MongoDB Connected: ${conn.connection.host}`);

      // DISABLE_AUTO_SEED=true (used by the synthetic demo stack): never load the private roster
      // and never run the local account seeders, which force-verify every driver and vehicle.
      // The demo seeds its own clearly synthetic accounts and keeps real verification gates.
      if (process.env.DISABLE_AUTO_SEED === 'true') {
        logger.info('[Auto-Seed] Disabled by DISABLE_AUTO_SEED=true (roster and demo accounts not touched).');
        await safeNormalizeAdminRoles();
        return;
      }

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

      // Auto-seed demo accounts (Driver, Student, Admin) — LOCAL DEV DATABASES ONLY.
      // These accounts use publicly known passwords; seeding them into a production or
      // cloud database would give anyone admin access.
      if (!isDemoSeedAllowed()) {
        logger.info('[Auto-Seed Accounts] Skipped: demo accounts are only seeded into a local dev database.');
        // Live database: lock demo accounts that older builds created with public passwords,
        // and grant admin rights to the accounts listed in ADMIN_EMAILS.
        await lockPublicDemoAccounts();
        await promoteConfiguredAdmins();
        await safeNormalizeAdminRoles();
        return;
      }
      try {
        const { seedDemoUsers } = await import('../scripts/seed-demo-users.js');
        const { seedTestAccounts } = await import('../scripts/seed-test-accounts.js');
        await seedDemoUsers({ skipConnect: true, skipDisconnect: true });
        await seedTestAccounts({ skipConnect: true, skipDisconnect: true });
        logger.info('[Auto-Seed] Permanent test accounts verified & active in MongoDB.');
      } catch (seedErr) {
        logger.warn(`[Auto-Seed Accounts] Non-blocking warning during auto-seed: ${seedErr}`);
      }
      await safeNormalizeAdminRoles();

      return;
    } catch (error) {
      const errMsg = (error as Error).message;
      logger.warn(`[Attempt ${attempt}/${maxRetries}] MongoDB connection failed: ${errMsg}`);

      // Fallback from localhost to 127.0.0.1 on connection refused
      if (uri.includes('localhost')) {
        uri = uri.replace('localhost', '127.0.0.1');
        logger.info('Retrying MongoDB connection using IPv4');
      }

      if (attempt === maxRetries) {
        logger.error(`Error connecting to MongoDB after ${maxRetries} attempts: ${errMsg}`);
        process.exit(1);
      }

      await new Promise((resolve) => setTimeout(resolve, retryIntervalMs));
    }
  }
};

export const checkTransactionSupport = async (): Promise<boolean> => {
  if (mongoose.connection.readyState !== 1) {
    return false;
  }
  let session: mongoose.ClientSession | null = null;
  try {
    session = await mongoose.startSession();
    session.startTransaction();
    await session.abortTransaction();
    return true;
  } catch (_err) {
    return false;
  } finally {
    if (session) {
      try {
        session.endSession();
      } catch (_) {}
    }
  }
};

