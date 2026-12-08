import type { TestServer } from './helpers.js';

let counter = 0;

/** Seeded campus geometry (provisional, synthetic - plan §2 open decision 3). */
export const MAIN_GATE = { lat: 22.9975, lng: 72.4888 };
export const SANAND_GATE = { lat: 22.9875, lng: 72.4887 };
/** ~30 m north of the main gate: close enough to count as the gate even without a gateId. */
export const NEAR_MAIN_GATE = { lat: 22.99777, lng: 72.4888 };
/** Inside the campus radius but not at a gate (the old "LJ Canteen" chip). */
export const CANTEEN = { lat: 22.9965, lng: 72.4895 };
export const ISCON = { lat: 23.0273, lng: 72.5075 };
export const PAKWAN = { lat: 23.0387, lng: 72.5118 };
export const HOME = { lat: 23.0378, lng: 72.6322 };

export const place = (address: string, p: { lat: number; lng: number }, extra: Record<string, unknown> = {}) => ({
  address,
  location: { type: 'Point' as const, coordinates: [p.lng, p.lat] as [number, number] },
  ...extra,
});

/**
 * An active driver able to offer rides: Driver role, verified e-mail, VERIFIED driver profile and an
 * approved vehicle. `affiliation` is written as given (omit it for an account that has none).
 */
export async function makeActiveDriver(
  server: TestServer,
  opts: { affiliation?: Record<string, unknown>; email?: string; extra?: Record<string, unknown>; profile?: Record<string, unknown> } = {},
) {
  const { User } = await import('../src/models/user.model.js');
  const { DriverProfile } = await import('../src/models/driverProfile.model.js');
  const { Vehicle } = await import('../src/models/vehicle.model.js');
  const uniq = `${Date.now().toString(36)}${++counter}`;
  const email = opts.email ?? `aff.driver.${uniq}@greenride.test`;
  const password = 'AffFixture123!';
  const user: any = await User.create({
    fullName: `Affiliation Driver ${uniq}`,
    email,
    password,
    role: 'Driver',
    isVerified: true,
    accountStatus: 'active',
    ...(opts.affiliation ? { affiliation: opts.affiliation } : {}),
    ...(opts.extra ?? {}),
  });
  const profile: any = await DriverProfile.create({
    userId: user._id,
    drivingLicenseNumber: `GJ01AFF${uniq}`.toUpperCase(),
    licenseExpiry: new Date(Date.now() + 365 * 86400000),
    studentId: `AFF${uniq}`,
    verificationStatus: 'VERIFIED',
    ...(opts.profile ?? {}),
  });
  const vehicle: any = await Vehicle.create({
    driverProfileId: profile._id,
    userId: user._id,
    vehicleType: 'four_wheeler',
    company: 'Tata',
    model: 'Nexon',
    color: 'White',
    registrationNumber: `GJ01AF${String(1000 + counter)}${uniq}`.toUpperCase(),
    seatCapacity: 4,
    fuelType: 'petrol',
    verificationStatus: 'approved',
    rcVerificationStatus: 'approved',
  });
  const { token } = await server.login(email, password);
  return { user, profile, vehicle, token, email, password };
}

/** The commute form payload (home → campus gate), as the web app sends it. */
export function commutePayload(vehicleId: string, overrides: Record<string, unknown> = {}) {
  return {
    homeAddress: 'Bapunagar, Ahmedabad',
    homeLat: HOME.lat,
    homeLng: HOME.lng,
    collegeAddress: 'LJ Campus Main Gate',
    collegeLat: MAIN_GATE.lat,
    collegeLng: MAIN_GATE.lng,
    collegeGateId: 'lj-main-gate',
    morningDepartureTime: '08:00',
    eveningReturnTime: '16:30',
    activeDays: [0, 1, 2, 3, 4, 5, 6],
    availableSeats: 2,
    vehicleId,
    ...overrides,
  };
}

/** A one-off ride body; the departure is ~26 h ahead so it is always in the future. */
export function rideBody(vehicleId: string, source: unknown, destination: unknown, extra: Record<string, unknown> = {}) {
  return {
    vehicleId,
    source,
    destination,
    departureTime: new Date(Date.now() + 26 * 3600 * 1000).toISOString(),
    availableSeats: 2,
    pricePerSeat: 0,
    ...extra,
  };
}
