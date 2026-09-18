import mongoose from 'mongoose';
import { User } from '../models/user.model.js';

async function check() {
  await mongoose.connect('mongodb://localhost:27017/greenride_db');
  const users = await User.find({}).select('+password');
  console.log('TOTAL USERS IN DB:', users.length);
  for (const u of users) {
    const match = await u.comparePassword('Password123!');
    console.log(`Email: "${u.email}", Role: ${u.role}, Password Match "Password123!": ${match}, Verified: ${u.isVerified}, Status: ${u.accountStatus}`);
  }
  await mongoose.disconnect();
}

check().catch(console.error);
