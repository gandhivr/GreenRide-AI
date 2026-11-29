import { TestServer } from './helpers.js';

let counter = 0;

/** Create a user + DriverProfile (+ optional Vehicle) directly in the DB. */
export async function makeDriver(opts: {
  status?: string;
  name?: string;
  email?: string;
  license?: string;
  studentId?: string;
  reg?: string | null;
  revoked?: boolean;
  docs?: { licensePhotoFront?: string; studentIdCardFront?: string; rcDocumentFront?: string; vehiclePhoto?: string };
} = {}) {
  const { User } = await import('../src/models/user.model.js');
  const { DriverProfile } = await import('../src/models/driverProfile.model.js');
  const { Vehicle } = await import('../src/models/vehicle.model.js');
  const n = ++counter;
  const uniq = `${Date.now().toString(36)}${n}`;
  const user: any = await User.create({
    fullName: opts.name ?? `Fixture Driver ${uniq}`,
    email: opts.email ?? `fixture.${uniq}@ljuniversity.edu.in`,
    password: 'FixturePassword123!',
    isVerified: true,
  });
  const profile: any = await DriverProfile.create({
    userId: user._id,
    drivingLicenseNumber: opts.license ?? `GJ01${uniq}`.toUpperCase(),
    licenseExpiry: new Date(Date.now() + 365 * 86400000),
    studentId: opts.studentId ?? `S${uniq}`,
    verificationStatus: opts.status ?? 'MANUAL_REVIEW',
    licensePhotoFront: opts.docs?.licensePhotoFront ?? '',
    studentIdCardFront: opts.docs?.studentIdCardFront ?? '',
    ...(opts.revoked ? { revokedAt: new Date() } : {}),
  });
  let vehicle: any = null;
  if (opts.reg !== null) {
    vehicle = await Vehicle.create({
      driverProfileId: profile._id,
      userId: user._id,
      vehicleType: 'four_wheeler',
      company: 'Tata',
      model: 'Nexon',
      color: 'White',
      registrationNumber: opts.reg ?? `GJ01AB${String(1000 + n)}${uniq}`.toUpperCase(),
      seatCapacity: 4,
      fuelType: 'petrol',
      verificationStatus: 'pending',
      rcDocumentFront: opts.docs?.rcDocumentFront ?? '',
      vehiclePhoto: opts.docs?.vehiclePhoto ?? '',
    });
  }
  return { user, profile, vehicle };
}

/** Log in as an admin account with the given adminRole (creates a fresh admin user). */
export async function adminToken(server: TestServer, adminRole: string | undefined) {
  const { User } = await import('../src/models/user.model.js');
  const uniq = `${Date.now().toString(36)}${++counter}`;
  const email = `admin.${uniq}@greenride.ai`;
  const user: any = await User.create({
    fullName: `Admin ${adminRole ?? 'none'}`,
    email,
    password: 'AdminFixture123!',
    role: 'Admin',
    adminRole,
    isVerified: true,
  });
  const { token } = await server.login(email, 'AdminFixture123!');
  return { token, user };
}

/** Create a ride for a driver fixture (from makeDriver). */
export async function makeRide(driver: { user: any; profile: any; vehicle: any }, opts: { departureOffsetMs?: number } = {}) {
  const { Ride } = await import('../src/models/ride.model.js');
  const place = (address: string, lng: number, lat: number) => ({ address, location: { type: 'Point', coordinates: [lng, lat] } });
  return Ride.create({
    driverProfileId: driver.profile._id,
    driverId: driver.user._id,
    vehicleId: driver.vehicle._id,
    source: place('Campus Gate', 72.5, 23.0),
    destination: place('City Centre', 72.6, 23.1),
    departureTime: new Date(Date.now() + (opts.departureOffsetMs ?? 3600000)),
    availableSeats: 3,
  });
}

/** Create a booking of `ride` for `passengerId`. */
export async function makeBooking(ride: any, passengerId: any) {
  const { Booking } = await import('../src/models/booking.model.js');
  return Booking.create({ rideId: ride._id, passengerId, driverId: ride.driverId });
}

/** Create an SOS record for a user. */
export async function makeSos(userId: any, message = 'Help needed') {
  const { SOS } = await import('../src/models/sos.model.js');
  return SOS.create({ userId, emergencyMessage: message });
}
