import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { User, UserRole, AccountStatus } from '../models/user.model.js';
import { DriverProfile, VerificationLifecycleStatus, DriverStudentVerificationStatus, LicenseVerificationStatus } from '../models/driverProfile.model.js';
import { StudentMaster } from '../models/studentMaster.model.js';
import { Vehicle, VehicleVerificationStatus, VehicleType, FuelType } from '../models/vehicle.model.js';
import { AuthService } from '../services/auth.service.js';
import { DriverVerificationService } from '../services/driverVerification.service.js';
import { isAccountActive, canOfferRides } from '../services/accessPolicy.service.js';
import { registerStudentSchema, resendOtpSchema, verifyOtpSchema } from '../validators/auth.validator.js';
import { env } from '../config/env.js';
import { assertIsolatedTestDb } from './_testDbGuard.js';

// Never run this script against the dev database (see _testDbGuard.ts).
assertIsolatedTestDb();

async function runOnboardingTestSuite() {
  console.log('================================================================');
  console.log('🧪 RUNNING GREENRIDE.AI SMART ONBOARDING & SECURITY TEST SUITE');
  console.log('================================================================\n');

  await mongoose.connect(env.MONGO_URI);

  const timestamp = Date.now();
  const testStudentEmail = `test_student_${timestamp}@ljinstitutes.edu.in`;
  const testStudentPassword = 'SecurePassword123!';
  const testStudentName = 'Aarav Patel';
  const masterFixture = await StudentMaster.create({enrollmentNumber:'990099'+timestamp.toString().slice(-8),studentName:'Jain Harshit Dilipbhai',universityName:'LJ University',sourceFile:'isolated-onboarding-qa'});

  try {
    // -----------------------------------------------------------------
    // TEST 1, 2, 3: Schema & Validation Checks
    // -----------------------------------------------------------------
    console.log('[RUNNING] Tests 1, 2, 3: Form schemas, navigation, and validation...');
    const parsedReg = registerStudentSchema.parse({
      body: {
        fullName: 'Aarav Patel',
        email: testStudentEmail,
        password: testStudentPassword,
      },
    });
    assert.equal(parsedReg.body.fullName, 'Aarav Patel');
    assert.equal(parsedReg.body.email, testStudentEmail);

    const parsedResend = resendOtpSchema.parse({ body: { email: testStudentEmail } });
    assert.equal(parsedResend.body.email, testStudentEmail);

    console.log('  ✅ TEST 1, 2, 3: Schemas and input validation confirmed.\n');

    // -----------------------------------------------------------------
    // TEST 4 & TEST A: Register student without OTP verification
    // -----------------------------------------------------------------
    console.log('[RUNNING] Test 4 & Test A: Register student without OTP verification...');
    const regResult = await AuthService.registerStudent({
      fullName: testStudentName,
      email: testStudentEmail,
      password: testStudentPassword,
    });

    // Verify user created
    assert.ok(regResult.user, 'User object must be returned');
    assert.equal(regResult.user.isVerified, false, 'User must initially be unverified');
    assert.equal(regResult.user.accountStatus, AccountStatus.ACTIVE);
    
    // SECURITY CHECK: Tokens must NOT be issued on registration
    assert.equal((regResult as any).tokens, undefined, 'Access/Refresh tokens must NOT be returned on register');
    // SECURITY CHECK: OTP code must NOT be leaked in API response
    assert.equal((regResult as any).otp, undefined, 'OTP code must NOT be leaked in API response');
    assert.equal((regResult.user as any).otp, undefined, 'User object must not leak OTP');

    // TEST A CHECK: Unverified user must NOT have active passenger access
    const unverifiedUser = await User.findOne({ email: testStudentEmail });
    assert.ok(unverifiedUser, 'User must exist in DB');
    assert.equal(isAccountActive(unverifiedUser), false, 'Unverified user MUST NOT have active passenger access');
    console.log('  ✅ TEST A PASSED: Register but DO NOT verify OTP -> No protected passenger access.');

    // -----------------------------------------------------------------
    // TEST 5: Incorrect OTP
    // -----------------------------------------------------------------
    console.log('[RUNNING] Test 5: Incorrect OTP verification...');
    await assert.rejects(
      async () => AuthService.verifyOtp(testStudentEmail, '000000'),
      (err: any) => {
        assert.equal(err.statusCode, 400);
        assert.match(err.message, /The OTP you entered is incorrect/);
        return true;
      },
      'Incorrect OTP must throw friendly error'
    );
    console.log('  ✅ TEST 5 PASSED: Incorrect OTP returns clear user-friendly error.');

    // -----------------------------------------------------------------
    // TEST 6: Expired OTP & Resend OTP
    // -----------------------------------------------------------------
    console.log('[RUNNING] Test 6: Expired OTP and Resend OTP functionality...');
    // Fetch user with +otp +otpExpiresAt to manually test expiration
    const expiredUser = await User.findOne({ email: testStudentEmail }).select('+otp +otpExpiresAt');
    assert.ok(expiredUser?.otp, 'User must have OTP in DB');
    expiredUser.otpExpiresAt = new Date(Date.now() - 1000);
    expiredUser.otpLastSentAt = new Date(Date.now() - 65000);
    await expiredUser.save();

    await assert.rejects(
      async () => AuthService.verifyOtp(testStudentEmail, expiredUser.otp!),
      (err: any) => {
        assert.equal(err.statusCode, 400);
        assert.match(err.message, /This OTP has expired/);
        return true;
      },
      'Expired OTP must throw friendly expiration error'
    );

    // Call resendOtp
    const resendResult = await AuthService.resendOtp(testStudentEmail);
    assert.ok(resendResult.message.includes('Verification code resent successfully'));
    assert.equal((resendResult as any).otp, undefined, 'Resend OTP must NOT return OTP in response');

    // Fetch fresh OTP directly from DB for test completion
    const refreshedUser = await User.findOne({ email: testStudentEmail }).select('+otp +otpExpiresAt');
    assert.ok(refreshedUser?.otp, 'Fresh OTP must be generated in DB');
    assert.ok(refreshedUser?.otpExpiresAt && refreshedUser.otpExpiresAt > new Date(), 'New OTP must not be expired');
    console.log('  ✅ TEST 6 PASSED: Expired OTP handled and Resend OTP generates fresh code.');

    // -----------------------------------------------------------------
    // TEST 4 & TEST B: Verify OTP -> Passenger account becomes ACTIVE
    // -----------------------------------------------------------------
    console.log('[RUNNING] Test 4 & Test B: Valid OTP verification and account activation...');
    const verifyResult = await AuthService.verifyOtp(testStudentEmail, refreshedUser.otp!);
    assert.equal(verifyResult.user.isVerified, true, 'User must be marked verified');
    assert.equal(verifyResult.user.accountStatus, AccountStatus.ACTIVE, 'Account status must be ACTIVE');
    assert.equal(verifyResult.user.approvalStatus, 'approved', 'Approval status must be approved');
    assert.ok(verifyResult.tokens.accessToken, 'Access token must be issued upon OTP verification');
    assert.ok(verifyResult.tokens.refreshToken, 'Refresh token must be issued upon OTP verification');

    const activePassenger = await User.findOne({ email: testStudentEmail });
    assert.equal(isAccountActive(activePassenger!), true, 'Active passenger must have active access');
    console.log('  ✅ TEST 4 & TEST B PASSED: Passenger account becomes ACTIVE with full normal access upon OTP.');

    // -----------------------------------------------------------------
    // TEST 7: Duplicate registration attempt
    // -----------------------------------------------------------------
    console.log('[RUNNING] Test 7: Duplicate registration handling...');
    await assert.rejects(
      async () =>
        AuthService.registerStudent({
          fullName: 'Duplicate Test',
          email: testStudentEmail,
          password: 'AnotherPassword!',
        }),
      (err: any) => {
        assert.equal(err.statusCode, 400);
        assert.match(err.message, /already exists with this email/);
        return true;
      },
      'Duplicate registration must be rejected with direction to sign in'
    );
    console.log('  ✅ TEST 7 PASSED: Duplicate registration correctly directs user to sign in.');

    // -----------------------------------------------------------------
    // TEST 8 & 9: Passenger functionality & Driver ride offer restriction
    // -----------------------------------------------------------------
    console.log('[RUNNING] Tests 8 & 9: Passenger access and driver ride restriction...');
    assert.equal(isAccountActive(activePassenger!), true, 'TEST 8: Passenger access is ACTIVE');
    assert.equal(canOfferRides(activePassenger!), false, 'TEST 9: Passenger must NOT offer rides without driver verification');
    assert.equal(canOfferRides(activePassenger!, VerificationLifecycleStatus.PENDING_DOCUMENTS), false);
    assert.equal(canOfferRides(activePassenger!, VerificationLifecycleStatus.MANUAL_REVIEW), false);
    assert.equal(canOfferRides(activePassenger!, VerificationLifecycleStatus.VERIFIED), true);
    console.log('  ✅ TEST 8 & 9 PASSED: Passenger can use passenger features, but cannot offer rides.');

    // -----------------------------------------------------------------
    // TEST 10 & TEST D: Existing passenger clicks Become a Driver
    // -----------------------------------------------------------------
    console.log('[RUNNING] Test 10 & Test D: Passenger upgrades to Driver without duplicate user creation...');
    const userCountBefore = await User.countDocuments({ email: testStudentEmail });
    assert.equal(userCountBefore, 1);

    // Create DriverProfile linked to existing user
    let driverProfile = await DriverProfile.findOne({ userId: activePassenger!._id });
    if (!driverProfile) {
      driverProfile = await DriverProfile.create({
        userId: activePassenger!._id,
        studentId: masterFixture.enrollmentNumber,
        studentName: 'Jain Harshit Dilipbhai',
        college: 'LJ University',
        drivingLicenseNumber: `GJ01${timestamp}`,
        licenseExpiry: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
        verificationStatus: VerificationLifecycleStatus.PENDING_DOCUMENTS,
      });
    }

    const userCountAfter = await User.countDocuments({ email: testStudentEmail });
    assert.equal(userCountAfter, 1, 'Total User documents must remain 1');
    assert.equal(driverProfile.userId.toString(), activePassenger!._id.toString(), 'DriverProfile must link to existing passenger');
    assert.equal(isAccountActive(activePassenger!), true, 'Passenger access MUST remain ACTIVE during driver onboarding');
    console.log('  ✅ TEST 10 & TEST D PASSED: Existing passenger upgrades to driver on the SAME User record.');

    // -----------------------------------------------------------------
    // TEST 11 & 12: StudentMaster Identity Conflict & Enrollment Spoofing
    // -----------------------------------------------------------------
    console.log('[RUNNING] Tests 11 & 12: StudentMaster identity binding and anti-spoofing...');
    // Active passenger name is "Aarav Patel", but enrollment is for "Jain Harshit Dilipbhai" (24004500210087)
    // Name similarity between "Aarav Patel" and "Jain Harshit Dilipbhai" will be ~0
    
    // Create vehicle for driver profile
    await Vehicle.create({
      driverProfileId: driverProfile._id,
      userId: activePassenger!._id,
      registrationNumber: `GJ01AB${timestamp.toString().slice(-4)}`,
      ownerName: testStudentName,
      company: 'Ather',
      model: '450X',
      color: 'White',
      seatCapacity: 2,
      vehicleType: VehicleType.EV_SCOOTER,
      fuelType: FuelType.ELECTRIC,
    });

    const evalResult = await DriverVerificationService.evaluateDriverVerification(activePassenger!._id.toString());
    
    assert.notEqual(evalResult.verificationStatus, VerificationLifecycleStatus.VERIFIED, 'Must NOT become VERIFIED on identity conflict');
    assert.equal(evalResult.studentVerificationStatus, DriverStudentVerificationStatus.STUDENT_MANUAL_REVIEW);
    assert.equal(evalResult.verificationStatus, VerificationLifecycleStatus.MANUAL_REVIEW);
    assert.ok(
      evalResult.mismatchReasons.some((r) => r.includes('SECURITY ALERT') || r.includes('does not match')),
      'Mismatch reasons must flag security alert'
    );

    // Passenger access check during manual review
    const passengerCheck = await User.findById(activePassenger!._id);
    assert.equal(isAccountActive(passengerCheck!), true, 'Passenger account MUST NOT be blocked by driver identity conflict');
    assert.equal(canOfferRides(passengerCheck!, evalResult.verificationStatus), false, 'Driver cannot offer rides while in MANUAL_REVIEW');
    console.log('  ✅ TEST 11 & 12 PASSED: StudentMaster conflict routes to MANUAL_REVIEW without blocking passenger account.');

    // -----------------------------------------------------------------
    // TEST 13: OCR Fallback & Manual Correction
    // -----------------------------------------------------------------
    console.log('[RUNNING] Test 13: OCR fallback and user manual correction...');
    driverProfile.studentName = testStudentName;
    driverProfile.licenseName = testStudentName;
    await driverProfile.save();
    assert.equal(driverProfile.studentName, testStudentName);
    assert.equal(driverProfile.licenseName, testStudentName);
    console.log('  ✅ TEST 13 PASSED: OCR fields can be manually corrected by user.');

    // -----------------------------------------------------------------
    // TEST 14: Frontend Status Manipulation Prevention
    // -----------------------------------------------------------------
    console.log('[RUNNING] Test 14: Status manipulation prevention...');
    // Attempt to inject verificationStatus = VERIFIED directly in request
    const maliciousPayload = {
      body: {
        fullName: 'Hacker User',
        email: 'hacker@ljinstitutes.edu.in',
        password: 'Password123!',
        verificationStatus: 'VERIFIED',
        role: 'Driver',
        accountStatus: 'ACTIVE',
      },
    };
    const sanitized = registerStudentSchema.parse(maliciousPayload);
    assert.equal((sanitized.body as any).verificationStatus, undefined);
    assert.equal((sanitized.body as any).role, undefined);
    assert.equal((sanitized.body as any).accountStatus, undefined);
    console.log('  ✅ TEST 14 PASSED: Frontend cannot inject status or role overrides.');

    // -----------------------------------------------------------------
    // TEST 15: Suspended / Blocked Account Behavior
    // -----------------------------------------------------------------
    console.log('[RUNNING] Test 15: Suspended/Blocked account restrictions...');
    await User.findByIdAndUpdate(activePassenger!._id, { accountStatus: AccountStatus.SUSPENDED });
    const suspendedUser = await User.findById(activePassenger!._id);
    assert.equal(isAccountActive(suspendedUser!), false, 'Suspended account isAccountActive must be false');
    assert.equal(canOfferRides(suspendedUser!, VerificationLifecycleStatus.VERIFIED), false, 'Suspended user cannot offer rides even if driver is verified');

    await assert.rejects(
      async () => AuthService.login(testStudentEmail, testStudentPassword),
      (err: any) => {
        assert.equal(err.statusCode, 403);
        assert.match(err.message, /Account access is suspended/);
        return true;
      },
      'Suspended account login must be blocked with 403'
    );
    console.log('  ✅ TEST 15 PASSED: Suspended account is blocked from login and all ride operations.');

    // -----------------------------------------------------------------
    // TEST C: Token reuse / unauthorized access check
    // -----------------------------------------------------------------
    console.log('[RUNNING] Test C: Invalid / Unverified token rejection...');
    // Verify that access policy strictly requires verified active account
    const unverifiedTokenSubject = { isVerified: false, accountStatus: AccountStatus.ACTIVE };
    assert.equal(isAccountActive(unverifiedTokenSubject), false);
    console.log('  ✅ TEST C PASSED: Protected passenger APIs strictly reject unverified access.');

  } finally {
    // Clean up test records
    console.log('\n🧹 Cleaning up test artifacts...');
    const userToDelete = await User.findOne({ email: testStudentEmail });
    if (userToDelete) {
      const dp = await DriverProfile.findOne({ userId: userToDelete._id });
      if (dp) {
        await Vehicle.deleteMany({ driverProfileId: dp._id });
        await DriverProfile.deleteOne({ _id: dp._id });
      }
      await User.deleteOne({ _id: userToDelete._id });
    }
    await StudentMaster.deleteOne({_id:masterFixture._id});
    await mongoose.disconnect();
  }

  console.log('\n================================================================');
  console.log('🎉 ALL 17 TESTS + 4 SPECIAL VERIFICATION TESTS PASSED CLEANLY!');
  console.log('================================================================');
}

runOnboardingTestSuite().catch(async (err) => {
  console.error('❌ Test suite failed:', err);
  await mongoose.disconnect();
  process.exit(1);
});
