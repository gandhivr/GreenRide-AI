/**
 * Synthetic demo seed for the local demo stack (see ../demo-stack.mjs).
 *
 * Creates clearly synthetic LJ accounts on the reserved `.test` domain (riders, Drivers A–E,
 * one admin: the System Admin; `--all-admin-roles` adds one account per limited admin role for the
 * permission walkthroughs). Every name starts with "Demo" and every roster id with "DEMO-".
 * M5: roster rows carry the synthetic institute DEMO-INST; Drivers A–D are campus-confirmed from
 * it, Driver E is left unassigned for the reviewer walkthrough.
 * The shared password below is public and demo-only: this script refuses to run against
 * anything except a loopback MongoDB database named `greenride_demo`.
 *
 * Idempotent: re-running updates the same accounts instead of duplicating them.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import { User, UserRole, AdminRole, AccountStatus } from '../../models/user.model.js';
import {
  DriverProfile,
  VerificationLifecycleStatus,
  DriverStudentVerificationStatus,
  LicenseVerificationStatus,
} from '../../models/driverProfile.model.js';
import { Vehicle, VehicleType, FuelType, VehicleVerificationStatus } from '../../models/vehicle.model.js';
import { StudentMaster } from '../../models/studentMaster.model.js';

export const DEMO_PASSWORD = 'GreenRideDemo#2026';
export const DEMO_DOMAIN = 'greenride.test';

/** Refuse anything but a loopback database whose name is exactly greenride_demo. */
export function demoDbProblem(uri: string | undefined, nodeEnv: string | undefined): string | null {
  if (nodeEnv === 'production') return 'NODE_ENV is production.';
  if (!uri) return 'MONGO_URI is not set.';
  const m = /^mongodb:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?\/([^?/]+)(\?.*)?$/.exec(uri);
  if (!m) return 'MONGO_URI must be a loopback mongodb:// address.';
  if (m[3] !== 'greenride_demo') return `database must be greenride_demo (got ${m[3]}).`;
  return null;
}

interface DemoDriver {
  key: string;
  enrollment: string;
  name: string;
  vehicle: { type: VehicleType; fuel: FuelType; company: string; model: string; color: string; seats: number; plate: string };
}

const RIDERS = [
  { email: `demo.rider1@${DEMO_DOMAIN}`, name: 'Demo Rider One', enrollment: 'DEMO-R01' },
  { email: `demo.rider2@${DEMO_DOMAIN}`, name: 'Demo Rider Two', enrollment: 'DEMO-R02' },
];

// Driver A has exactly one approved passenger seat (two-wheeler), matching the release scenario.
const DRIVERS: DemoDriver[] = [
  { key: 'a', enrollment: 'DEMO-D0A', name: 'Demo Driver A', vehicle: { type: VehicleType.TWO_WHEELER, fuel: FuelType.PETROL, company: 'Demo', model: 'Scooter A', color: 'Grey', seats: 1, plate: 'DEMO0A0001' } },
  { key: 'b', enrollment: 'DEMO-D0B', name: 'Demo Driver B', vehicle: { type: VehicleType.FOUR_WHEELER, fuel: FuelType.PETROL, company: 'Demo', model: 'Hatchback B', color: 'White', seats: 3, plate: 'DEMO0B0002' } },
  { key: 'c', enrollment: 'DEMO-D0C', name: 'Demo Driver C', vehicle: { type: VehicleType.FOUR_WHEELER, fuel: FuelType.PETROL, company: 'Demo', model: 'Sedan C', color: 'Blue', seats: 3, plate: 'DEMO0C0003' } },
  { key: 'd', enrollment: 'DEMO-D0D', name: 'Demo Driver D', vehicle: { type: VehicleType.EV_CAR, fuel: FuelType.ELECTRIC, company: 'Demo', model: 'EV D', color: 'Green', seats: 3, plate: 'DEMO0D0004' } },
  { key: 'e', enrollment: 'DEMO-D0E', name: 'Demo Driver E', vehicle: { type: VehicleType.EV_SCOOTER, fuel: FuelType.ELECTRIC, company: 'Demo', model: 'EV Scooter E', color: 'Black', seats: 1, plate: 'DEMO0E0005' } },
];

/**
 * College decision (9 Dec 2026): one admin, who can do everything. The System Admin passes every
 * admin permission check (rbac.middleware.ts), so the demo seeds only this account.
 */
const ADMIN = { email: `demo.sysadmin@${DEMO_DOMAIN}`, name: 'Demo System Admin', adminRole: AdminRole.SYSTEM_ADMIN };

/**
 * Role-limited admin accounts, seeded only with `--all-admin-roles`. The permission code still
 * supports these roles, and the automated browser walkthroughs (backend/e2e/m2, m3, m5) use them
 * to show that a limited admin is refused. They are not part of the college's set-up.
 */
const ROLE_ADMINS = [
  { email: `demo.reviewer@${DEMO_DOMAIN}`, name: 'Demo Verification Reviewer', adminRole: AdminRole.VERIFICATION_REVIEWER },
  { email: `demo.safety@${DEMO_DOMAIN}`, name: 'Demo Safety Operator', adminRole: AdminRole.SAFETY_OPERATOR },
  { email: `demo.support@${DEMO_DOMAIN}`, name: 'Demo Support Operator', adminRole: AdminRole.SUPPORT_OPERATOR },
];

/** True when the command line asks for the role-limited admin accounts as well. */
export function wantsAllAdminRoles(argv: readonly string[] = process.argv): boolean {
  return argv.includes('--all-admin-roles');
}

export interface SeedDemoOptions {
  /** Also seed the three role-limited admin accounts (permission walkthroughs only). */
  allAdminRoles?: boolean;
}

async function upsertUser(fields: Record<string, unknown> & { email: string }) {
  let user = await User.findOne({ email: fields.email });
  if (!user) user = new User(fields);
  else user.set(fields);
  user.password = DEMO_PASSWORD; // re-hashed by the model's save hook
  await user.save();
  return user;
}

export async function seedDemo(options: SeedDemoOptions = {}): Promise<void> {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const roster = JSON.parse(fs.readFileSync(path.join(here, 'synthetic-roster.json'), 'utf8')) as Array<Record<string, string>>;
  for (const { instituteCode, ...r } of roster) {
    // M5: rows name the synthetic institute DEMO-INST (→ campus lj-main); a row without one is reset.
    await StudentMaster.findOneAndUpdate(
      { enrollmentNumber: r.enrollmentNumber },
      instituteCode
        ? { $set: { ...r, instituteCode, sourceFile: 'synthetic-demo-roster' } }
        : { $set: { ...r, sourceFile: 'synthetic-demo-roster' }, $unset: { instituteCode: 1 } },
      { upsert: true, new: true },
    );
  }

  const common = {
    isVerified: true,
    approvalStatus: 'approved',
    onboardingCompleted: true,
    accountStatus: AccountStatus.ACTIVE,
    universityName: 'LJ University',
  };

  for (const r of RIDERS) {
    await upsertUser({ ...common, email: r.email, fullName: r.name, role: UserRole.STUDENT, enrollmentNumber: r.enrollment });
  }

  for (const d of DRIVERS) {
    const master = await StudentMaster.findOne({ enrollmentNumber: d.enrollment });
    // M5: Drivers A–D hold a roster record with an institute, so their campus is confirmed from the
    // roster. Driver E's record has none: unassigned until a reviewer confirms (the M5 walkthrough).
    const affiliation = master?.instituteCode
      ? {
          status: 'verified',
          source: 'roster',
          instituteCode: master.instituteCode,
          campusIds: ['lj-main'],
          rosterRecordId: master._id,
          at: new Date(),
        }
      : { status: 'unassigned', campusIds: [] };
    const user = await upsertUser({
      ...common,
      email: `demo.driver.${d.key}@${DEMO_DOMAIN}`,
      fullName: d.name,
      role: UserRole.DRIVER,
      enrollmentNumber: d.enrollment,
      affiliation,
    });
    const profileFields = {
      userId: user._id,
      drivingLicenseNumber: `DEMO-DL-${d.key.toUpperCase()}0001`,
      licenseExpiry: new Date(Date.now() + 365 * 24 * 3600 * 1000),
      studentId: d.enrollment,
      studentName: d.name,
      college: 'LJ University',
      studentMasterRecordId: master?._id,
      verificationStatus: VerificationLifecycleStatus.VERIFIED,
      studentVerificationStatus: DriverStudentVerificationStatus.STUDENT_VERIFIED,
      licenseVerificationStatus: LicenseVerificationStatus.VALID,
      verificationScore: 100,
      verificationChecks: {
        studentIdPresent: true,
        studentMasterVerified: true,
        licensePresent: true,
        licenseFormatValid: true,
        licenseNotExpired: true,
        rcPresent: true,
        rcFormatValid: true,
        identityConsistent: true,
      },
      mismatchReasons: [],
      vehicleVerified: true,
    };
    let profile = await DriverProfile.findOne({ userId: user._id });
    if (!profile) profile = await DriverProfile.create(profileFields);
    else {
      profile.set(profileFields);
      await profile.save();
    }
    const vehicleFields = {
      driverProfileId: profile._id,
      userId: user._id,
      vehicleType: d.vehicle.type,
      company: d.vehicle.company,
      model: d.vehicle.model,
      color: d.vehicle.color,
      registrationNumber: d.vehicle.plate,
      seatCapacity: d.vehicle.seats,
      fuelType: d.vehicle.fuel,
      verificationStatus: VehicleVerificationStatus.APPROVED,
      rcVerificationStatus: VehicleVerificationStatus.APPROVED,
    };
    const vehicle = await Vehicle.findOne({ driverProfileId: profile._id });
    if (!vehicle) await Vehicle.create(vehicleFields);
    else {
      vehicle.set(vehicleFields);
      await vehicle.save();
    }
  }

  await upsertUser({ ...common, email: ADMIN.email, fullName: ADMIN.name, role: UserRole.ADMIN, adminRole: ADMIN.adminRole });
  if (options.allAdminRoles) {
    for (const a of ROLE_ADMINS) {
      await upsertUser({ ...common, email: a.email, fullName: a.name, role: UserRole.ADMIN, adminRole: a.adminRole });
    }
  } else {
    // A demo database seeded earlier may still hold them: one admin means removing them.
    await User.deleteMany({ email: { $in: ROLE_ADMINS.map((a) => a.email) } });
  }

  // M6: Drivers C and D get a saved commute to the LJ main gate, so "Go online" works in one tap.
  // Their "home areas" are public landmarks (synthetic; nobody lives there), stored snapped by M6.
  const { RecurringTemplateService } = await import('../../services/recurringTemplate.service.js');
  for (const c of DEMO_COMMUTES) {
    const user = await User.findOne({ email: `demo.driver.${c.key}@${DEMO_DOMAIN}` });
    const vehicle = user ? await Vehicle.findOne({ userId: user._id }) : null;
    if (!user || !vehicle) continue;
    await RecurringTemplateService.saveRegularCommuteProfile(String(user._id), {
      vehicleId: String(vehicle._id),
      homeAddress: c.homeLabel,
      homeLat: c.home.lat,
      homeLng: c.home.lng,
      collegeGateId: 'lj-main-gate',
      morningDepartureTime: '08:30',
      eveningReturnTime: '17:30',
      activeDays: [0, 1, 2, 3, 4, 5, 6],
      availableSeats: 2,
    });
  }
}

/** M6 demo commutes (public landmarks as synthetic home areas). */
export const DEMO_COMMUTES = [
  { key: 'c', homeLabel: 'Prahlad Nagar Garden area (synthetic home)', home: { lat: 23.013, lng: 72.5061 } },
  { key: 'd', homeLabel: 'Iscon Cross Roads area (synthetic home)', home: { lat: 23.0273, lng: 72.5075 } },
];

// CLI entry: `node ... tsx src/scripts/demo/seed-demo.ts` (run by demo-stack.mjs).
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const problem = demoDbProblem(process.env.MONGO_URI, process.env.NODE_ENV);
  if (problem) {
    console.error(`seed-demo refused: ${problem}`);
    process.exit(1);
  }
  (async () => {
    await mongoose.connect(process.env.MONGO_URI!);
    await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
    const allAdminRoles = wantsAllAdminRoles();
    await seedDemo({ allAdminRoles });
    const counts = {
      riders: RIDERS.length,
      drivers: DRIVERS.length,
      admins: allAdminRoles ? 1 + ROLE_ADMINS.length : 1,
      roster: await StudentMaster.countDocuments({}),
    };
    console.log(`[seed-demo] synthetic accounts ready ${JSON.stringify(counts)}`);
    await mongoose.disconnect();
  })().catch(async (err) => {
    console.error('[seed-demo] failed:', err);
    await mongoose.disconnect().catch(() => undefined);
    process.exit(1);
  });
}
