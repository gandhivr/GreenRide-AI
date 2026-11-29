import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import mongoose from 'mongoose';
import app from '../app.js';
import { env } from '../config/env.js';
import { User, UserRole, AdminRole, AccountStatus } from '../models/user.model.js';
import { DriverProfile, VerificationLifecycleStatus } from '../models/driverProfile.model.js';
import { Vehicle, VehicleType, FuelType, VehicleVerificationStatus } from '../models/vehicle.model.js';
import { Ride, RideStatus } from '../models/ride.model.js';
import { Booking, BookingStatus } from '../models/booking.model.js';
import { AuditLog } from '../models/auditLog.model.js';
import { SupportCase, CaseCategory, CaseStatus, CasePriority } from '../models/supportCase.model.js';
import { Announcement, AnnouncementAudience, AnnouncementStatus } from '../models/announcement.model.js';
import { SOS, EmergencyStatus } from '../models/sos.model.js';
import { MfaService } from '../services/mfa.service.js';
import { generateAccessToken } from '../utils/jwt.util.js';
import { assertIsolatedTestDb } from './_testDbGuard.js';

// Never run this script against the dev database (see _testDbGuard.ts).
assertIsolatedTestDb();

let passed = 0;
let failed = 0;

function pass(name: string) {
  passed++;
  console.log(`PASS ${passed}: ${name}`);
}

function fail(name: string, error: any) {
  failed++;
  console.error(`FAIL: ${name}`);
  console.error(error);
  process.exitCode = 1;
}

async function run() {
  console.log('🚀 Starting Phase 5 Safety & Campus Operations Test Suite...\n');

  // Connect to isolated MongoDB replica
  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(env.MONGO_URI);
  }

  // Bind express app to dynamic local port
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const port = (server.address() as any).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  const createdUserIds: mongoose.Types.ObjectId[] = [];

  async function makeUser(role: UserRole, adminRole?: AdminRole, prefix = 'p5') {
    const unique = new mongoose.Types.ObjectId().toString().slice(-6);
    const u = await User.create({
      fullName: `User ${prefix}_${unique}`,
      email: `${prefix}_${unique}@example.edu`,
      password: 'TestPassword123!',
      role,
      adminRole: adminRole || (role === UserRole.ADMIN ? AdminRole.SYSTEM_ADMIN : undefined),
      isVerified: true,
      accountStatus: AccountStatus.ACTIVE,
    });
    createdUserIds.push(u._id);
    return u;
  }

  async function request(tokenUser: any, path: string, method = 'GET', body?: any): Promise<{ status: number; body: any }> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (tokenUser) {
      const token = generateAccessToken({
        userId: tokenUser._id.toString(),
        role: tokenUser.role,
        adminRole: tokenUser.adminRole,
      });
      headers.Authorization = `Bearer ${token}`;
    }
    const res = await fetch(baseUrl + path, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
    const data: any = await res.json().catch(() => ({}));
    return { status: res.status, body: data };
  }

  try {
    // -------------------------------------------------------------
    // SECTION 1: Granular Administrator Roles & RBAC Matrix
    // -------------------------------------------------------------
    console.log('\n--- SECTION 1: Granular Administrator Roles (RBAC) ---');

    const sysAdmin = await makeUser(UserRole.ADMIN, AdminRole.SYSTEM_ADMIN, 'sysadmin');
    const reviewer = await makeUser(UserRole.ADMIN, AdminRole.VERIFICATION_REVIEWER, 'reviewer');
    const safetyOp = await makeUser(UserRole.ADMIN, AdminRole.SAFETY_OPERATOR, 'safety');
    const supportOp = await makeUser(UserRole.ADMIN, AdminRole.SUPPORT_OPERATOR, 'support');
    const student = await makeUser(UserRole.STUDENT, undefined, 'student');
    const targetUser = await makeUser(UserRole.STUDENT, undefined, 'target');

    // 1.1 Non-admin student cannot access admin endpoints
    await (async () => {
      const res = await request(student, '/api/admin/users');
      assert.equal(res.status, 403, 'Regular student should get 403 on admin user directory');
      pass('Non-admin student receives 403 Forbidden on admin directory');
    })();

    // 1.2 System Admin can access user directory and audit logs
    await (async () => {
      const res = await request(sysAdmin, '/api/admin/users');
      assert.equal(res.status, 200, 'System admin should access user directory');
      assert.ok(res.body.data.users.length > 0, 'Users array returned');
      pass('System Admin can access user directory');
    })();

    // 1.3 System Admin can access immutable audit logs
    await (async () => {
      const res = await request(sysAdmin, '/api/admin/audit-logs');
      assert.equal(res.status, 200, 'System admin can access audit logs');
      pass('System Admin can access audit logs');
    })();

    // 1.4 Verification Reviewer CANNOT access audit logs (403)
    await (async () => {
      const res = await request(reviewer, '/api/admin/audit-logs');
      assert.equal(res.status, 403, 'Reviewer should receive 403 on audit logs');
      pass('Verification Reviewer receives 403 Forbidden on audit logs');
    })();

    // 1.5 Safety Operator CANNOT access audit logs (403)
    await (async () => {
      const res = await request(safetyOp, '/api/admin/audit-logs');
      assert.equal(res.status, 403, 'Safety operator should receive 403 on audit logs');
      pass('Safety Operator receives 403 Forbidden on audit logs');
    })();

    // 1.6 Support Operator CANNOT access audit logs (403)
    await (async () => {
      const res = await request(supportOp, '/api/admin/audit-logs');
      assert.equal(res.status, 403, 'Support operator should receive 403 on audit logs');
      pass('Support Operator receives 403 Forbidden on audit logs');
    })();

    // 1.7 Verification Reviewer CAN access verification queue
    await (async () => {
      const res = await request(reviewer, '/api/admin/verifications/queue');
      assert.equal(res.status, 200, 'Reviewer can access verification queue');
      pass('Verification Reviewer can access verification queue');
    })();

    // 1.8 Support Operator CANNOT access verification queue (403)
    await (async () => {
      const res = await request(supportOp, '/api/admin/verifications/queue');
      assert.equal(res.status, 403, 'Support operator cannot access verification queue');
      pass('Support Operator receives 403 on verification queue');
    })();

    // 1.9 Safety Operator CANNOT suspend without permission if role does not allow
    // Safety operator can suspend users, but Support operator cannot!
    await (async () => {
      const res = await request(supportOp, `/api/admin/users/${targetUser._id}/suspend`, 'POST', {
        reason: 'Unauthorized suspension attempt by support',
      });
      assert.equal(res.status, 403, 'Support operator cannot suspend user');
      pass('Support Operator receives 403 on user suspension');
    })();

    // -------------------------------------------------------------
    // SECTION 2: Real Administrator MFA (RFC 6238 TOTP & Recovery Codes)
    // -------------------------------------------------------------
    console.log('\n--- SECTION 2: Administrator MFA (TOTP & Recovery Codes) ---');

    const mfaAdmin = await makeUser(UserRole.ADMIN, AdminRole.SYSTEM_ADMIN, 'mfa_admin');

    let mfaSecret = '';
    let recoveryCodes: string[] = [];

    // 2.1 MFA Setup initiates and provides secret & 8 recovery codes
    await (async () => {
      const res = await request(mfaAdmin, '/api/admin/mfa/setup', 'POST');
      assert.equal(res.status, 200, 'MFA setup succeeded');
      assert.ok(res.body.data.secret, 'Secret returned');
      assert.ok(res.body.data.otpauthUri.startsWith('otpauth://totp/'), 'Valid otpauth URI');
      assert.equal(res.body.data.recoveryCodes.length, 8, '8 recovery codes generated');
      mfaSecret = res.body.data.secret;
      recoveryCodes = res.body.data.recoveryCodes;
      pass('MFA setup returns valid Base32 secret and 8 recovery codes');
    })();

    // 2.2 Verifying with an invalid 6-digit TOTP code fails with 400
    await (async () => {
      const res = await request(mfaAdmin, '/api/admin/mfa/verify', 'POST', {
        code: '000000',
      });
      assert.equal(res.status, 400, 'Invalid TOTP should be rejected');
      pass('MFA verify rejects invalid 6-digit code with 400');
    })();

    // 2.3 Verifying with valid RFC 6238 TOTP code activates MFA
    await (async () => {
      const validCode = MfaService.generateCurrentTotp(mfaSecret);
      const res = await request(mfaAdmin, '/api/admin/mfa/verify', 'POST', {
        code: validCode,
      });
      assert.equal(res.status, 200, 'Valid TOTP verification succeeded');
      assert.equal(res.body.data.method, 'totp');
      assert.ok(res.body.data.accessToken, 'Issued access token on MFA completion');

      const updatedUser = await User.findById(mfaAdmin._id);
      assert.equal(updatedUser?.mfaEnabled, true, 'User mfaEnabled should now be true');
      pass('Valid TOTP code activates MFA and grants access token');
    })();

    let loginMfaToken = '';

    // 2.4 Login with MFA-enabled admin returns mfaRequired challenge
    await (async () => {
      const res = await request(null, '/api/auth/login', 'POST', {
        email: mfaAdmin.email,
        password: 'TestPassword123!',
      });
      assert.equal(res.status, 200);
      assert.equal(res.body.data.mfaRequired, true, 'Login flags mfaRequired: true');
      assert.ok(res.body.data.mfaToken, 'Short-lived mfaToken issued');
      loginMfaToken = res.body.data.mfaToken;
      pass('Login on MFA-enabled admin returns mfaRequired challenge');
    })();

    // 2.5 Single-use recovery code successfully verifies login
    await (async () => {
      const chosenRecoveryCode = recoveryCodes[0];
      const res = await request(null, '/api/admin/mfa/verify', 'POST', {
        mfaToken: loginMfaToken,
        code: chosenRecoveryCode,
      });
      assert.equal(res.status, 200, 'Recovery code verification succeeded');
      assert.equal(res.body.data.method, 'recovery');
      assert.ok(res.body.data.accessToken, 'Access token provided via recovery code');
      pass('Single-use recovery code verifies successfully and authenticates session');
    })();

    // 2.6 Reusing the exact same recovery code fails (already burned)
    await (async () => {
      // Re-login to get fresh mfaToken
      const loginRes = await request(null, '/api/auth/login', 'POST', {
        email: mfaAdmin.email,
        password: 'TestPassword123!',
      });
      const reusedMfaToken = loginRes.body.data.mfaToken;
      const reusedCode = recoveryCodes[0];
      const res = await request(null, '/api/admin/mfa/verify', 'POST', {
        mfaToken: reusedMfaToken,
        code: reusedCode,
      });
      assert.equal(res.status, 400, 'Used recovery code must be rejected');
      pass('Reusing a consumed recovery code is rejected with 400 (burned single-use)');
    })();

    // 2.7 Rate-limiting lockout after 5 consecutive invalid MFA attempts
    await (async () => {
      const loginRes = await request(null, '/api/auth/login', 'POST', {
        email: mfaAdmin.email,
        password: 'TestPassword123!',
      });
      const lockoutMfaToken = loginRes.body.data.mfaToken;

      // Send invalid attempts until lockout triggers
      let lockedOut = false;
      for (let i = 0; i < 6; i++) {
        const res = await request(null, '/api/admin/mfa/verify', 'POST', {
          mfaToken: lockoutMfaToken,
          code: '999999',
        });
        if (res.status === 429) {
          lockedOut = true;
          break;
        }
      }
      assert.equal(lockedOut, true, 'Account must be locked out after 5 failures');
      pass('5 consecutive invalid MFA attempts trigger HTTP 429 temporary account lockout');
    })();

    // -------------------------------------------------------------
    // SECTION 3: Account Controls & Immediate Session Invalidation
    // -------------------------------------------------------------
    console.log('\n--- SECTION 3: Account Controls & Session Revocation ---');

    const victimUser = await makeUser(UserRole.STUDENT, undefined, 'victim');

    // Issue an active JWT before suspension
    const victimToken = generateAccessToken({
      userId: victimUser._id.toString(),
      role: victimUser.role,
    });

    // 3.1 Verify victim can make authenticated call
    await (async () => {
      const res = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { Authorization: `Bearer ${victimToken}` },
      });
      assert.equal(res.status, 200, 'Active victim user should access /api/auth/me');
      pass('Active user accesses authenticated endpoint normally');
    })();

    // 3.2 Suspend user via Admin Endpoint
    await (async () => {
      const res = await request(sysAdmin, `/api/admin/users/${victimUser._id}/suspend`, 'POST', {
        reason: 'Violated campus safety rules during commute ride',
      });
      assert.equal(res.status, 200, 'Suspension endpoint returned 200');
      assert.equal(res.body.data.user.accountStatus, AccountStatus.SUSPENDED);
      pass('Administrator suspends user account with mandatory justification');
    })();

    // 3.3 Victim's previously issued JWT must IMMEDIATELY fail
    await (async () => {
      const res = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { Authorization: `Bearer ${victimToken}` },
      });
      assert.ok(res.status === 401 || res.status === 403, 'Suspended user token must be rejected immediately');
      pass('Suspension immediately invalidates existing JWT sessions (sessionsRevokedAt / accountStatus)');
    })();

    // 3.3b Explicit sessionsRevokedAt timestamp check (returns 401)
    await (async () => {
      const activeUser = await makeUser(UserRole.STUDENT, undefined, 'active_revoked');
      const activeToken = generateAccessToken({
        userId: activeUser._id.toString(),
        role: activeUser.role,
        iat: Math.floor(Date.now() / 1000) - 60,
      });
      activeUser.sessionsRevokedAt = new Date();
      await activeUser.save();
      const res = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { Authorization: `Bearer ${activeToken}` },
      });
      assert.equal(res.status, 401, 'Token issued before sessionsRevokedAt must return 401');
      pass('Token issued prior to sessionsRevokedAt is rejected with 401');
    })();

    // 3.4 Reactivate user
    await (async () => {
      const res = await request(sysAdmin, `/api/admin/users/${victimUser._id}/reactivate`, 'POST', {
        reason: 'Completed campus safety review and cleared by committee',
      });
      assert.equal(res.status, 200, 'Reactivation succeeded');
      assert.equal(res.body.data.user.accountStatus, AccountStatus.ACTIVE);
      pass('Administrator reactivates user account');
    })();

    // 3.5 Block user permanently
    await (async () => {
      const res = await request(sysAdmin, `/api/admin/users/${victimUser._id}/block`, 'POST', {
        reason: 'Repeated severe infractions',
      });
      assert.equal(res.status, 200, 'User blocked');
      assert.equal(res.body.data.user.accountStatus, AccountStatus.BLOCKED);
      pass('Administrator blocks user permanently');
    })();

    // 3.6 Revoke driver eligibility
    const driverUser = await makeUser(UserRole.DRIVER, undefined, 'revoked_driver');
    const driverProfile = await DriverProfile.create({
      userId: driverUser._id,
      drivingLicenseNumber: `DL${driverUser._id}`,
      licenseExpiry: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      verificationStatus: VerificationLifecycleStatus.VERIFIED,
    });

    await (async () => {
      const res = await request(sysAdmin, `/api/admin/drivers/${driverUser._id}/revoke`, 'POST', {
        reason: 'License expired and not renewed in grace period',
      });
      assert.equal(res.status, 200, 'Driver eligibility revoked');
      const updatedProfile = await DriverProfile.findOne({ userId: driverUser._id });
      assert.equal(updatedProfile?.verificationStatus, VerificationLifecycleStatus.REJECTED);
      pass('Administrator revokes driver eligibility and sets status to REJECTED');
    })();

    // -------------------------------------------------------------
    // SECTION 4: Immutable Audit Logging
    // -------------------------------------------------------------
    console.log('\n--- SECTION 4: Immutable Audit Logging ---');

    // 4.1 Audit log entries exist from previous administrative operations
    await (async () => {
      const logs = await AuditLog.find({ adminId: sysAdmin._id });
      assert.ok(logs.length >= 3, 'Audit log entries recorded for admin actions');
      pass('Administrative actions automatically recorded in AuditLog');
    })();

    // 4.2 Direct mutation attempts on AuditLog are blocked by Mongoose schema
    await (async () => {
      let updateBlocked = false;
      try {
        await AuditLog.updateOne({ adminId: sysAdmin._id }, { action: 'TAMPERED_ACTION' });
      } catch (err: any) {
        updateBlocked = true;
        assert.ok(err.message.includes('immutable'), 'Error explicitly mentions immutability');
      }
      assert.equal(updateBlocked, true, 'AuditLog.updateOne must throw an error');
      pass('AuditLog.updateOne is strictly blocked by immutability hooks');
    })();

    // 4.3 Direct delete attempts on AuditLog are blocked
    await (async () => {
      let deleteBlocked = false;
      try {
        await AuditLog.deleteMany({ adminId: sysAdmin._id });
      } catch (err: any) {
        deleteBlocked = true;
        assert.ok(err.message.includes('immutable'), 'Error explicitly mentions immutability');
      }
      assert.equal(deleteBlocked, true, 'AuditLog.deleteMany must throw an error');
      pass('AuditLog.deleteMany is strictly blocked by immutability hooks');
    })();

    // -------------------------------------------------------------
    // SECTION 5: User Reporting & Support Cases
    // -------------------------------------------------------------
    console.log('\n--- SECTION 5: User Reporting & Support Cases ---');

    let caseId = '';

    // 5.1 Student submits support case report
    await (async () => {
      const res = await request(student, '/api/support/cases', 'POST', {
        category: CaseCategory.HARASSMENT,
        description: 'Driver repeatedly made inappropriate comments during ride.',
        priority: CasePriority.HIGH,
        reportedUserId: driverUser._id.toString(),
      });
      assert.equal(res.status, 201, 'Support case created');
      assert.ok(res.body.data.supportCase.caseNumber.startsWith('CASE-'), 'Case number generated');
      caseId = res.body.data.supportCase._id;
      pass('Student submits support case with unique case number and priority');
    })();

    // 5.2 Support operator retrieves cases
    await (async () => {
      const res = await request(supportOp, '/api/admin/support/cases?category=HARASSMENT');
      assert.equal(res.status, 200, 'Support operator retrieved cases');
      assert.ok(res.body.data.cases.length > 0, 'Cases retrieved');
      pass('Support operator retrieves filtered support cases');
    })();

    // 5.3 Support operator updates case status to IN_PROGRESS and then RESOLVED
    await (async () => {
      const res = await request(supportOp, `/api/admin/support/cases/${caseId}`, 'PATCH', {
        status: CaseStatus.RESOLVED,
        internalNotes: 'Contacted passenger and warned driver according to campus policy.',
        resolutionNotes: 'Driver disciplined; safety check confirmed resolution.',
      });
      assert.equal(res.status, 200, 'Case updated');
      assert.equal(res.body.data.supportCase.status, CaseStatus.RESOLVED);
      pass('Support operator resolves support case with resolution notes');
    })();

    // -------------------------------------------------------------
    // SECTION 6: Campus Announcements
    // -------------------------------------------------------------
    console.log('\n--- SECTION 6: Campus Announcements ---');

    let announcementId = '';

    // 6.1 Support operator creates student-targeted announcement
    await (async () => {
      const res = await request(supportOp, '/api/admin/announcements', 'POST', {
        title: 'Campus North Gate Road Closure',
        body: 'North gate road will be under repaving this Tuesday. Plan your pickup at South Gate.',
        targetAudience: AnnouncementAudience.STUDENTS,
        priority: 'HIGH',
      });
      assert.equal(res.status, 201, 'Announcement created');
      announcementId = res.body.data.announcement._id;
      pass('Admin publishes campus announcement with audience targeting');
    })();

    // 6.2 Querying for STUDENTS audience returns the announcement
    await (async () => {
      const res = await request(student, '/api/announcements?audience=STUDENTS');
      assert.equal(res.status, 200);
      const items = res.body.data.announcements;
      assert.ok(items.some((a: any) => a._id === announcementId), 'Student sees the announcement');
      pass('Students receive student-targeted announcements');
    })();

    // 6.3 Querying for DRIVERS audience filters out student-only announcement
    await (async () => {
      const res = await request(driverUser, '/api/announcements?audience=DRIVERS');
      assert.equal(res.status, 200);
      const items = res.body.data.announcements;
      assert.ok(!items.some((a: any) => a._id === announcementId), 'Driver does not see student-only announcement');
      pass('Drivers do not receive student-targeted announcements (proper filtering)');
    })();

    // 6.4 System Admin archives announcement
    await (async () => {
      const res = await request(sysAdmin, `/api/admin/announcements/${announcementId}`, 'DELETE');
      assert.equal(res.status, 200, 'Announcement archived');
      pass('System Admin archives campus announcement');
    })();

    // -------------------------------------------------------------
    // SECTION 7: Operational SOS Emergency State Machine
    // -------------------------------------------------------------
    console.log('\n--- SECTION 7: Operational SOS Emergency State Machine ---');

    // Setup an active ride with driver and student passenger
    const sosDriver = await makeUser(UserRole.DRIVER, undefined, 'sos_driver');
    const sosPassenger = await makeUser(UserRole.STUDENT, undefined, 'sos_pass');

    const sosDriverProfile = await DriverProfile.create({
      userId: sosDriver._id,
      drivingLicenseNumber: `DL${sosDriver._id}`,
      licenseExpiry: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      verificationStatus: VerificationLifecycleStatus.VERIFIED,
    });

    const vehicle = await Vehicle.create({
      driverProfileId: sosDriverProfile._id,
      userId: sosDriver._id,
      registrationNumber: `GJ01AB${sosDriver._id.toString().slice(-4)}`,
      company: 'Hyundai',
      model: 'Grand i10',
      vehicleType: VehicleType.FOUR_WHEELER,
      color: 'White',
      seatCapacity: 4,
      fuelType: FuelType.CNG,
      rcVerificationStatus: VehicleVerificationStatus.APPROVED,
      verificationStatus: VehicleVerificationStatus.APPROVED,
    });

    const activeRide = await Ride.create({
      driverProfileId: sosDriverProfile._id,
      driverId: sosDriver._id,
      vehicleId: vehicle._id,
      source: {
        address: 'LJ University Gate 1',
        location: { type: 'Point', coordinates: [72.49, 22.99] },
      },
      destination: {
        address: 'SG Highway Iscon Cross Road',
        location: { type: 'Point', coordinates: [72.50, 23.02] },
      },
      routeCoordinates: [
        [72.49, 22.99],
        [72.50, 23.02],
      ],
      departureTime: new Date(),
      availableSeats: 3,
      bookedSeats: 1,
      pricePerSeat: 40,
      rideStatus: RideStatus.ACTIVE,
    });

    await Booking.create({
      rideId: activeRide._id,
      passengerId: sosPassenger._id,
      driverId: sosDriver._id,
      seatsBooked: 1,
      totalPrice: 40,
      seatNumber: 1,
      bookingStatus: BookingStatus.ONGOING,
      pickupLocation: {
        address: 'LJ University Gate 1',
        location: { type: 'Point', coordinates: [72.49, 22.99] },
      },
      dropoffLocation: {
        address: 'SG Highway Iscon Cross Road',
        location: { type: 'Point', coordinates: [72.50, 23.02] },
      },
    });

    let sosIncidentId = '';

    // 7.1 Passenger triggers emergency SOS on active ride
    await (async () => {
      const res = await request(sosPassenger, `/api/rides/${activeRide._id}/sos`, 'POST', {
        emergencyType: 'medical',
        message: 'Severe dizziness, passenger requires medical assistance.',
        latitude: 23.001,
        longitude: 72.495,
      });
      assert.equal(res.status, 201, 'SOS triggered');
      assert.ok(res.body.data.incident._id, 'Incident created');
      sosIncidentId = res.body.data.incident._id;
      pass('Passenger triggers Emergency SOS with location and emergency details');
    })();

    // 7.2 Safety Operator lists active incidents
    await (async () => {
      const res = await request(safetyOp, '/api/sos/active');
      assert.equal(res.status, 200, 'Active incidents retrieved');
      assert.ok(
        res.body.data.incidents.some((inc: any) => inc._id === sosIncidentId),
        'Incident found in active list'
      );
      pass('Safety Operator retrieves active SOS incidents');
    })();

    // 7.3 Support Operator receives 403 trying to acknowledge SOS
    await (async () => {
      const res = await request(supportOp, `/api/sos/${sosIncidentId}/acknowledge`, 'PATCH');
      assert.equal(res.status, 403, 'Support operator should receive 403 on SOS acknowledge');
      pass('Support Operator receives 403 when attempting to acknowledge SOS');
    })();

    // 7.4 Safety Operator acknowledges incident -> status becomes ACKNOWLEDGED
    await (async () => {
      const res = await request(safetyOp, `/api/sos/${sosIncidentId}/acknowledge`, 'PATCH');
      assert.equal(res.status, 200, 'Incident acknowledged');
      assert.equal(res.body.data.emergencyStatus, EmergencyStatus.ACKNOWLEDGED);
      pass('Safety Operator acknowledges emergency incident');
    })();

    // 7.5 Safety Operator resolves incident with mandatory resolution notes
    await (async () => {
      const res = await request(safetyOp, `/api/sos/${sosIncidentId}/resolve`, 'PATCH', {
        resolutionNotes: 'Ambulance dispatched to roadside stop; student safely evaluated by medical team.',
        status: EmergencyStatus.RESOLVED,
      });
      assert.equal(res.status, 200, 'Incident resolved');
      assert.equal(res.body.data.emergencyStatus, EmergencyStatus.RESOLVED);
      pass('Safety Operator resolves incident with mandatory operational notes');
    })();

    // 7.6 Terminal incident no longer appears in active incidents list
    await (async () => {
      const res = await request(safetyOp, '/api/sos/active');
      assert.equal(res.status, 200);
      assert.ok(
        !res.body.data.incidents.some((inc: any) => inc._id === sosIncidentId),
        'Resolved incident removed from active list'
      );
      pass('Resolved emergency incident transitions out of active SOS monitor');
    })();

    console.log('\n====================================================');
    console.log(`Phase 5 Test Suite Results: ${passed} PASSED, ${failed} FAILED`);
    console.log('====================================================\n');
  } catch (err: any) {
    fail('Unexpected Test Suite Error', err);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await mongoose.disconnect();
  }
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
