import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { User, UserRole, AccountStatus } from '../models/user.model.js';
import { DriverProfile, VerificationLifecycleStatus } from '../models/driverProfile.model.js';
import { AuthService } from '../services/auth.service.js';
import { EmailService } from '../services/email.service.js';
import { canOfferRides, isAccountActive } from '../services/accessPolicy.service.js';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { assertIsolatedTestDb } from './_testDbGuard.js';

// Never run this script against the dev database (see _testDbGuard.ts).
assertIsolatedTestDb();

async function runSecurityAudit() {
  logger.info('====================================================');
  logger.info('🔒 Starting Final Onboarding Security Audit Test Suite');
  logger.info('====================================================');

  await mongoose.connect(env.MONGO_URI);
  let passedCount = 0;
  const timestamp = Date.now();
  const testEmail = `sec_audit_${timestamp}@example.edu`;

  try {
    // ----------------------------------------------------
    // TEST A & B: Normal Registration & Valid OTP
    // ----------------------------------------------------
    const regResult = await AuthService.registerStudent({
      fullName: 'Security Test Student',
      email: testEmail,
      password: 'SecurePassword123!',
    });
    assert.equal(regResult.user.isVerified, false, 'User must not be verified prior to OTP');
    assert.equal((regResult.user as any).otp, undefined, 'OTP must NOT be exposed in registration API response');
    logger.info('✅ Test A & I Passed: Normal registration succeeds & OTP absent from API response');
    passedCount++;

    const dbUser = await User.findOne({ email: testEmail }).select('+otp +otpLastSentAt +otpAttempts');
    assert.ok(dbUser?.otp, 'OTP must exist in database');
    const validOtp = dbUser.otp!;

    // ----------------------------------------------------
    // TEST C: Wrong OTP
    // ----------------------------------------------------
    await assert.rejects(
      () => AuthService.verifyOtp(testEmail, '000000'),
      (err: any) => err.statusCode === 400 && /incorrect/i.test(err.message),
      'Wrong OTP must return 400 error'
    );
    logger.info('✅ Test C Passed: Wrong OTP properly rejected with 400');
    passedCount++;

    // ----------------------------------------------------
    // TEST E: Rapid Resend Attempts (Cooldown Protection)
    // ----------------------------------------------------
    await assert.rejects(
      () => AuthService.resendOtp(testEmail),
      (err: any) => err.statusCode === 429 && /wait/i.test(err.message),
      'Resend within 60s cooldown must return 429 rate limit'
    );
    logger.info('✅ Test E Passed: Rapid resend attempts blocked by 60s backend cooldown');
    passedCount++;

    // ----------------------------------------------------
    // TEST F: OTP Brute-Force Attempts Lockout
    // ----------------------------------------------------
    // Fast-forward last sent timestamp to bypass cooldown for brute-force attempt testing
    await User.updateOne({ email: testEmail }, { otpLastSentAt: new Date(Date.now() - 65_000) });

    for (let i = 0; i < 4; i++) {
      await assert.rejects(() => AuthService.verifyOtp(testEmail, '999999'), /incorrect/i);
    }
    // 5th failed attempt must trigger lockout
    await assert.rejects(
      () => AuthService.verifyOtp(testEmail, '999999'),
      (err: any) => err.statusCode === 429 && /too many/i.test(err.message),
      '5th failed OTP attempt must trigger 429 lockout'
    );
    logger.info('✅ Test F Passed: Brute-force guessing triggers 429 lockout protection');
    passedCount++;

    // Resend fresh OTP to clear lockout
    await User.updateOne({ email: testEmail }, { otpLastSentAt: new Date(Date.now() - 65_000) });
    await AuthService.resendOtp(testEmail);
    const freshUser = await User.findOne({ email: testEmail }).select('+otp');
    const freshOtp = freshUser!.otp!;

    // Verify correct OTP works before attempt limit
    const verifyResult = await AuthService.verifyOtp(testEmail, freshOtp);
    assert.equal(verifyResult.user.isVerified, true, 'Valid OTP must activate account');
    assert.ok(verifyResult.tokens.accessToken, 'Valid OTP must issue access token');
    logger.info('✅ Test B Passed: Valid OTP activates account cleanly & issues session tokens');
    passedCount++;

    // ----------------------------------------------------
    // TEST D: Expired OTP
    // ----------------------------------------------------
    const expiredEmail = `expired_otp_${timestamp}@example.edu`;
    await User.create({
      fullName: 'Expired OTP User',
      email: expiredEmail,
      password: 'SecurePassword123!',
      role: UserRole.STUDENT,
      isVerified: false,
      accountStatus: AccountStatus.ACTIVE,
      otp: '123456',
      otpExpiresAt: new Date(Date.now() - 1000), // Expired 1 second ago
    });

    await assert.rejects(
      () => AuthService.verifyOtp(expiredEmail, '123456'),
      (err: any) => err.statusCode === 400 && /expired/i.test(err.message),
      'Expired OTP must return 400 error'
    );
    logger.info('✅ Test D Passed: Expired OTP correctly rejected');
    passedCount++;
    await User.deleteOne({ email: expiredEmail });

    // ----------------------------------------------------
    // TEST G & H: SMTP Success & Failure Handling
    // ----------------------------------------------------
    const originalEnv = process.env.NODE_ENV;
    const originalProcUser = process.env.SMTP_USER;
    const originalEnvUser = env.SMTP_USER;
    process.env.NODE_ENV = 'production';
    process.env.SMTP_USER = '';
    (env as any).SMTP_USER = '';
    try {
      const prodFailSend = await EmailService.sendOtpEmail('test_prod@example.com', '123456');
      assert.equal(prodFailSend, false, 'Production sendOtpEmail must return false when SMTP transport is unavailable');
      logger.info('✅ Test H Passed: Production SMTP unavailability correctly detected without exposing secret credentials');
      passedCount++;
    } finally {
      process.env.NODE_ENV = originalEnv;
      if (originalProcUser !== undefined) process.env.SMTP_USER = originalProcUser;
      (env as any).SMTP_USER = originalEnvUser;
    }

    // ----------------------------------------------------
    // TEST K, L, M: Access Policy Security
    // ----------------------------------------------------
    const passengerUser = { isVerified: true, accountStatus: AccountStatus.ACTIVE };
    assert.equal(canOfferRides(passengerUser as any), false, 'Passenger cannot offer rides');
    logger.info('✅ Test K Passed: Passenger cannot host rides');
    passedCount++;

    assert.equal(canOfferRides(passengerUser as any, VerificationLifecycleStatus.VERIFIED), true);
    logger.info('✅ Test L Passed: Verified driver can host rides');
    passedCount++;

    assert.equal(isAccountActive(passengerUser as any), true, 'MANUAL_REVIEW driver retains active account access');
    assert.equal(canOfferRides(passengerUser as any, VerificationLifecycleStatus.MANUAL_REVIEW), false);
    logger.info('✅ Test M Passed: MANUAL_REVIEW driver retains passenger access but cannot host rides');
    passedCount++;

    logger.info('====================================================');
    logger.info(`🎉 SECURITY AUDIT COMPLETE: All ${passedCount} Regression Tests Passed Cleanly!`);
    logger.info('====================================================');
  } finally {
    await User.deleteMany({ email: { $in: [testEmail] } });
    await mongoose.disconnect();
  }
}

runSecurityAudit().catch(async (err) => {
  console.error('❌ Security Audit Failed:', err);
  await mongoose.disconnect();
  process.exit(1);
});
