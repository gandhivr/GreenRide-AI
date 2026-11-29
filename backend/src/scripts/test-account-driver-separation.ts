import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { AccountStatus, User, UserRole } from '../models/user.model.js';
import { VerificationLifecycleStatus } from '../models/driverProfile.model.js';
import { canOfferRides, isAccountActive } from '../services/accessPolicy.service.js';
import { registerStudentSchema } from '../validators/auth.validator.js';
import { AuthService } from '../services/auth.service.js';
import { env } from '../config/env.js';
import { assertIsolatedTestDb } from './_testDbGuard.js';

// Never run this script against the dev database (see _testDbGuard.ts).
assertIsolatedTestDb();

const active = { isVerified: true, accountStatus: AccountStatus.ACTIVE };
const unverified = { isVerified: false, accountStatus: AccountStatus.ACTIVE };
const suspended = { isVerified: true, accountStatus: AccountStatus.SUSPENDED };
const blocked = { isVerified: true, accountStatus: AccountStatus.BLOCKED };

async function run() {
  assert.equal(isAccountActive(active as any), true, 'OTP-verified ACTIVE passenger must have access');
  assert.equal(isAccountActive(unverified as any), false, 'OTP must remain mandatory');
  assert.equal(canOfferRides(active as any), false, 'NOT_APPLIED passenger must not offer rides');
  assert.equal(canOfferRides(active as any, VerificationLifecycleStatus.PENDING_DOCUMENTS), false);
  assert.equal(canOfferRides(active as any, VerificationLifecycleStatus.MANUAL_REVIEW), false);
  assert.equal(canOfferRides(active as any, VerificationLifecycleStatus.VERIFIED), true);
  assert.equal(canOfferRides(suspended as any, VerificationLifecycleStatus.VERIFIED), false);
  assert.equal(canOfferRides(blocked as any, VerificationLifecycleStatus.VERIFIED), false);

  const injected = registerStudentSchema.parse({
    body: {
      fullName: 'Test Student',
      email: 'test@example.edu',
      password: 'secure-password',
      accountStatus: 'active',
      driverStatus: 'VERIFIED',
      approvalStatus: 'approved',
    },
  });
  assert.deepEqual(Object.keys(injected.body).sort(), ['email', 'fullName', 'password']);

  await mongoose.connect(env.MONGO_URI);
  const email = `account_separation_${Date.now()}@example.edu`;
  try {
    const user = await User.create({
      fullName: 'Account Separation Test',
      email,
      password: 'secure-password',
      role: UserRole.STUDENT,
      isVerified: false,
      accountStatus: AccountStatus.ACTIVE,
      approvalStatus: 'pending',
      otp: '123456',
      otpExpiresAt: new Date(Date.now() + 60_000),
    });

    const verified = await AuthService.verifyOtp(email, '123456');
    const verifiedUser = (verified as any).user || verified;
    assert.equal(verifiedUser.isVerified, true);
    assert.equal(verifiedUser.accountStatus, AccountStatus.ACTIVE);
    assert.equal(verifiedUser.approvalStatus, 'approved');

    const login = await AuthService.login(email, 'secure-password');
    assert.equal(login.user.accountStatus, AccountStatus.ACTIVE);
    assert.equal(login.user.isVerified, true);

    await User.findByIdAndUpdate(user._id, { accountStatus: AccountStatus.SUSPENDED });
    await assert.rejects(() => AuthService.login(email, 'secure-password'), /Account access is suspended/);
  } finally {
    await User.deleteOne({ email });
    await mongoose.disconnect();
  }

  console.log('Account/driver separation and OTP activation tests passed.');
}

run().catch(async (error) => {
  console.error(error);
  await mongoose.disconnect();
  process.exitCode = 1;
});
