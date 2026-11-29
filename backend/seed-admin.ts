import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { User, UserRole, AdminRole } from './src/models/user.model.js';

dotenv.config();
import { assertDemoSeedAllowed } from './src/utils/demoSeedGuard.js';

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/greenride_db';

async function seedAdmin() {
  try {
    await mongoose.connect(MONGO_URI);
    console.log('Connected to MongoDB for admin seeding...');

    const adminEmail = 'admin@greenride.ai';
    const adminPassword = 'AdminPassword123!';

    const existingAdmin = await User.findOne({ email: adminEmail });
    if (existingAdmin) {
      console.log(`✅ Admin account already exists: ${adminEmail}`);
      process.exit(0);
    }

    const adminUser = await User.create({
      fullName: 'System Administrator',
      email: adminEmail,
      password: adminPassword,
      role: UserRole.ADMIN,
      adminRole: AdminRole.SYSTEM_ADMIN,
      isVerified: true,
      approvalStatus: 'approved',
      onboardingCompleted: true,
    });

    console.log('🎉 Default Admin User Successfully Created!');
    console.log(`   Email: ${adminUser.email}`);
    console.log(`   Role: ${adminUser.role}`);
    console.log(`   Password: ${adminPassword}`);
    process.exit(0);
  } catch (error) {
    console.error('❌ Error seeding admin user:', error);
    process.exit(1);
  }
}

assertDemoSeedAllowed('seed-admin');
seedAdmin();
