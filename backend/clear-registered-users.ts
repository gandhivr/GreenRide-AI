import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { User } from './src/models/user.model.js';
import { DriverProfile } from './src/models/driverProfile.model.js';
import { Vehicle } from './src/models/vehicle.model.js';
import { Notification } from './src/models/notification.model.js';

dotenv.config();

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/greenride_db';

const DEMO_EMAILS = [
  'admin@greenride.ai',
  'student@greenride.ai',
  'driver@greenride.ai'
];

async function clearRegisteredUsers() {
  if (process.env.NODE_ENV === 'production' || MONGO_URI.includes('mongodb+srv')) {
    console.error('❌ SAFETY BLOCK: Destructive database scripts cannot be executed in production or against Atlas URIs.');
    process.exit(1);
  }

  try {
    await mongoose.connect(MONGO_URI);
    console.log('🌱 Connected to MongoDB to clean up user registrations...');

    // Find all users excluding core demo accounts
    const nonDemoUsers = await User.find({ email: { $nin: DEMO_EMAILS } });
    const userIds = nonDemoUsers.map(u => u._id);
    const emails = nonDemoUsers.map(u => u.email);

    console.log(`Found ${nonDemoUsers.length} non-demo registered user(s) to remove:`);
    emails.forEach(e => console.log(` - ${e}`));

    if (userIds.length > 0) {
      // 1. Delete associated Driver Profiles
      const dpRes = await DriverProfile.deleteMany({ userId: { $in: userIds } });
      console.log(`✅ Deleted ${dpRes.deletedCount} Driver Profile(s).`);

      // 2. Delete associated Vehicles
      const vRes = await Vehicle.deleteMany({ userId: { $in: userIds } });
      console.log(`✅ Deleted ${vRes.deletedCount} Vehicle record(s).`);

      // 3. Delete associated Notifications
      const notifRes = await Notification.deleteMany({
        $or: [
          { 'studentDetails.email': { $in: emails } },
          { 'driverDetails.email': { $in: emails } }
        ]
      });
      console.log(`✅ Deleted ${notifRes.deletedCount} Notification record(s).`);

      // 4. Delete User Accounts
      const uRes = await User.deleteMany({ _id: { $in: userIds } });
      console.log(`✅ Deleted ${uRes.deletedCount} User account(s).`);
    } else {
      console.log('ℹ️ No registered user accounts found to clear.');
    }

    console.log('\n🎉 All registered user accounts cleared! Your Gmail addresses are now available for re-registration.');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error clearing registered users:', error);
    process.exit(1);
  }
}

clearRegisteredUsers();
