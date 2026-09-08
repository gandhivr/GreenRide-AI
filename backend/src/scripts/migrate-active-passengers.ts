import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { AccountStatus, User } from '../models/user.model.js';

const apply = process.argv.includes('--apply');

async function run() {
  await mongoose.connect(env.MONGO_URI);

  const safeFilter = {
    isVerified: true,
    approvalStatus: 'pending',
    accountStatus: AccountStatus.ACTIVE,
  } as const;

  const candidates = await User.find(safeFilter).select('_id email role accountStatus isVerified approvalStatus');
  console.log(`${apply ? 'Migrating' : 'Dry run:'} ${candidates.length} OTP-verified active account(s).`);

  if (apply && candidates.length > 0) {
    const result = await User.updateMany(safeFilter, {
      $set: { approvalStatus: 'approved', onboardingCompleted: true },
    });
    console.log(`Updated ${result.modifiedCount} account(s). Driver verification records were not changed.`);
  } else if (!apply) {
    console.log('No data changed. Re-run with --apply after reviewing the count.');
  }

  await mongoose.disconnect();
}

run().catch(async (error) => {
  console.error(error);
  await mongoose.disconnect();
  process.exitCode = 1;
});
