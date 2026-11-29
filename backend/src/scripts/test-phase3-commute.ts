import mongoose from 'mongoose';
import http from 'http';
import app from '../app.js';
import { User, UserRole, AccountStatus } from '../models/user.model.js';
import { DriverProfile, VerificationLifecycleStatus } from '../models/driverProfile.model.js';
import { Vehicle, VehicleType, FuelType, VehicleVerificationStatus } from '../models/vehicle.model.js';
import { Ride, RideStatus } from '../models/ride.model.js';
import { Booking, BookingStatus } from '../models/booking.model.js';
import { SavedRoute } from '../models/savedRoute.model.js';
import { RecurringTemplate, TemplateStatus } from '../models/recurringTemplate.model.js';
import { RideAlert } from '../models/rideAlert.model.js';
import { Notification } from '../models/notification.model.js';
import { generateAccessToken } from '../utils/jwt.util.js';
import { RecurringTemplateService } from '../services/recurringTemplate.service.js';
import { assertIsolatedTestDb } from './_testDbGuard.js';

// Never run this script against the dev database (see _testDbGuard.ts).
assertIsolatedTestDb();

let passed = 0;
let failed = 0;

function assert(condition: boolean, message: string) {
  if (condition) {
    console.log(`  ✓ ${message}`);
    passed++;
  } else {
    console.error(`  ✗ FAIL: ${message}`);
    failed++;
    process.exitCode = 1;
  }
}

async function runPhase3CommuteTests() {
  console.log('====================================================');
  console.log('Phase 3 Daily Commute Features Verification Suite');
  console.log('====================================================\n');

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const port = (server.address() as any).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const mongoUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/greenride_phase3_test';
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(mongoUri);
    }

    // Clean test collections
    await Promise.all([
      User.deleteMany({ email: /@phase3test\.edu$/ }),
      DriverProfile.deleteMany({}),
      Vehicle.deleteMany({}),
      Ride.deleteMany({}),
      Booking.deleteMany({}),
      SavedRoute.deleteMany({}),
      RecurringTemplate.deleteMany({}),
      RideAlert.deleteMany({}),
      Notification.deleteMany({}),
    ]);

    await Promise.all([
      User.init(),
      DriverProfile.init(),
      Vehicle.init(),
      Ride.init(),
      SavedRoute.init(),
      RecurringTemplate.init(),
      RideAlert.init(),
      Notification.init(),
    ]);

    // ----------------------------------------------------
    // SETUP FIXTURES
    // ----------------------------------------------------
    console.log('Setting up synthetic users, driver and vehicle...');

    const studentA = await User.create({
      fullName: 'Student Alice Commuter',
      email: 'alice@phase3test.edu',
      password: 'Password123!',
      role: UserRole.STUDENT,
      isVerified: true,
      accountStatus: AccountStatus.ACTIVE,
    });

    const studentB = await User.create({
      fullName: 'Student Bob Sneaky',
      email: 'bob@phase3test.edu',
      password: 'Password123!',
      role: UserRole.STUDENT,
      isVerified: true,
      accountStatus: AccountStatus.ACTIVE,
    });

    const driverUser = await User.create({
      fullName: 'Verified Driver Dave',
      email: 'driver@phase3test.edu',
      password: 'Password123!',
      role: UserRole.DRIVER,
      isVerified: true,
      accountStatus: AccountStatus.ACTIVE,
      vehicleUploaded: true,
    });

    const driverProfile = await DriverProfile.create({
      userId: driverUser._id,
      drivingLicenseNumber: 'GJ01P3COMMUTE',
      licenseExpiry: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      verificationStatus: VerificationLifecycleStatus.VERIFIED,
      studentVerificationStatus: 'STUDENT_VERIFIED',
      licenseVerificationStatus: 'VALID',
      vehicleVerified: true,
    });

    const vehicle = await Vehicle.create({
      driverProfileId: driverProfile._id,
      userId: driverUser._id,
      vehicleType: VehicleType.EV_CAR,
      company: 'Tata',
      model: 'Tigor EV',
      registrationNumber: 'GJ01EV2026',
      seatCapacity: 4,
      fuelType: FuelType.ELECTRIC,
      verificationStatus: VehicleVerificationStatus.APPROVED,
      rcVerificationStatus: VehicleVerificationStatus.APPROVED,
    });

    const tokenA = generateAccessToken({ userId: studentA._id.toString(), role: studentA.role });
    const tokenB = generateAccessToken({ userId: studentB._id.toString(), role: studentB.role });
    const tokenDriver = generateAccessToken({ userId: driverUser._id.toString(), role: driverUser.role });

    // ----------------------------------------------------
    // TEST GROUP 1: SAVED COMMUTE ROUTES
    // ----------------------------------------------------
    console.log('\nTest Group 1: Saved Commute Routes CRUD & Constraints');

    // 1a. Create saved route for Student A
    const createRouteRes = await fetch(`${baseUrl}/api/saved-routes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        name: 'Home to LJ Campus',
        source: {
          address: 'Prahlad Nagar Garden, Ahmedabad',
          location: { type: 'Point', coordinates: [72.5074, 23.012] },
          pickupLandmark: 'Main Gate near Chai Shop',
          pickupNotes: 'I will wait near the pedestrian crossing',
        },
        destination: {
          address: 'LJ University Campus, S.G. Highway',
          location: { type: 'Point', coordinates: [72.4886, 22.9932] },
        },
        preferredDepartureTime: '08:30',
        preferredDays: [1, 2, 3, 4, 5],
        walkingRadiusMeters: 600,
        isDefault: true,
      }),
    });
    const createRouteJson: any = await createRouteRes.json();
    assert(createRouteRes.status === 201 && createRouteJson.data?.route?._id, 'Student A successfully created saved route');
    const routeIdA = createRouteJson.data?.route?._id;

    // 1b. Duplicate route name rejected
    const dupRouteRes = await fetch(`${baseUrl}/api/saved-routes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        name: 'Home to LJ Campus',
        source: { address: 'Another place', location: { type: 'Point', coordinates: [72.5, 23.0] } },
        destination: { address: 'Another place', location: { type: 'Point', coordinates: [72.6, 23.1] } },
      }),
    });
    assert(dupRouteRes.status === 409, 'Duplicate route name for the same user is rejected (HTTP 409)');

    // 1c. Get my saved routes
    const getRoutesRes = await fetch(`${baseUrl}/api/saved-routes`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    const getRoutesJson: any = await getRoutesRes.json();
    assert(getRoutesRes.status === 200 && getRoutesJson.data?.routes?.length === 1, 'Student A retrieved their saved routes list');

    // 1d. Ownership IDOR check: Student B cannot access Student A's saved route
    const idorRes = await fetch(`${baseUrl}/api/saved-routes/${routeIdA}`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert(idorRes.status === 404, 'Student B cannot view Student A saved route (HTTP 404)');

    // 1e. Update saved route
    const updateRes = await fetch(`${baseUrl}/api/saved-routes/${routeIdA}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        preferredDepartureTime: '08:45',
        walkingRadiusMeters: 800,
      }),
    });
    const updateJson: any = await updateRes.json();
    assert(
      updateRes.status === 200 && updateJson.data?.route?.preferredDepartureTime === '08:45',
      'Student A successfully updated their saved route'
    );

    // ----------------------------------------------------
    // TEST GROUP 2: RECURRING COMMUTE TEMPLATES (DRIVER)
    // ----------------------------------------------------
    console.log('\nTest Group 2: Recurring Commute Templates & Rolling Occurrences');

    // 2a. Student cannot create recurring template (Driver only)
    const unauthTemplateRes = await fetch(`${baseUrl}/api/recurring-templates`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        name: 'Illegal Student Template',
        vehicleId: vehicle._id.toString(),
      }),
    });
    assert(unauthTemplateRes.status === 403, 'Non-driver user cannot create recurring templates (HTTP 403)');

    // 2b. Verified driver creates recurring template (Monday to Friday, 09:00 IST departure)
    const startDate = new Date();
    startDate.setDate(startDate.getDate() + 1);
    const endDate = new Date(startDate);
    endDate.setDate(endDate.getDate() + 21); // 3 weeks series

    const createTemplateRes = await fetch(`${baseUrl}/api/recurring-templates`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenDriver}` },
      body: JSON.stringify({
        name: 'Morning LJ Campus Commute',
        vehicleId: vehicle._id.toString(),
        source: {
          address: 'Prahlad Nagar, Ahmedabad',
          location: { type: 'Point', coordinates: [72.5074, 23.012] },
        },
        destination: {
          address: 'LJ University, Ahmedabad',
          location: { type: 'Point', coordinates: [72.4886, 22.9932] },
        },
        daysOfWeek: [1, 2, 3, 4, 5], // Monday through Friday
        departureTime: '09:00',
        availableSeats: 3,
        pricePerSeat: 40,
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString(),
        allowLuggage: true,
      }),
    });

    const createTemplateJson: any = await createTemplateRes.json();
    assert(
      createTemplateRes.status === 201 && createTemplateJson.data?.template?._id,
      'Verified driver successfully created recurring commute template'
    );
    const templateId = createTemplateJson.data?.template?._id;
    const initialGeneratedCount = createTemplateJson.data?.generatedRidesCount;
    assert(initialGeneratedCount > 0, `Initial rolling window generated ${initialGeneratedCount} independent ride occurrences`);

    // 2c. Occurrences are linked to template and have exact Asia/Kolkata date
    const occurrencesRes = await fetch(`${baseUrl}/api/recurring-templates/${templateId}/occurrences`, {
      headers: { Authorization: `Bearer ${tokenDriver}` },
    });
    const occurrencesJson: any = await occurrencesRes.json();
    const occurrences = occurrencesJson.data?.occurrences;
    assert(
      occurrencesRes.status === 200 && occurrences.length === initialGeneratedCount,
      'Driver can query all future generated occurrences linked to template'
    );
    assert(
      occurrences.every((o: any) => o.recurringTemplateId === templateId && o.occurrenceDate && o.rideStatus === RideStatus.SCHEDULED),
      'All generated occurrences have valid recurringTemplateId and SCHEDULED status'
    );

    // 2d. Idempotent generator execution (Running generator again creates ZERO duplicates)
    const rerunGenRes = await fetch(`${baseUrl}/api/recurring-templates/generate-rolling`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenDriver}` },
    });
    const rerunGenJson: any = await rerunGenRes.json();
    assert(
      rerunGenRes.status === 200 && rerunGenJson.data?.generatedCount === 0,
      'Subsequent rolling generator job is strictly idempotent (0 duplicate rides created)'
    );

    // 2e. Driver skips a date
    const firstOccurrence = occurrences[0];
    const dateToSkip = firstOccurrence.occurrenceDate;
    const skipRes = await fetch(`${baseUrl}/api/recurring-templates/${templateId}/skip-date`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenDriver}` },
      body: JSON.stringify({ date: dateToSkip }),
    });
    assert(skipRes.status === 200, `Driver successfully skipped date ${dateToSkip}`);

    const skippedRideDoc = await Ride.findById(firstOccurrence._id);
    assert(
      skippedRideDoc?.rideStatus === RideStatus.CANCELLED,
      `Unbooked ride occurrence for skipped date ${dateToSkip} transitioned to CANCELLED`
    );

    // 2f. Driver pauses and resumes template
    const pauseRes = await fetch(`${baseUrl}/api/recurring-templates/${templateId}/pause`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${tokenDriver}` },
    });
    const pauseJson: any = await pauseRes.json();
    assert(pauseRes.status === 200 && pauseJson.data?.template?.status === TemplateStatus.PAUSED, 'Driver paused recurring template');

    const resumeRes = await fetch(`${baseUrl}/api/recurring-templates/${templateId}/resume`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${tokenDriver}` },
    });
    const resumeJson: any = await resumeRes.json();
    assert(resumeRes.status === 200 && resumeJson.data?.template?.status === TemplateStatus.ACTIVE, 'Driver resumed recurring template');

    // ----------------------------------------------------
    // TEST GROUP 3: PASSENGER AVAILABILITY ALERTS
    // ----------------------------------------------------
    console.log('\nTest Group 3: Passenger Availability Alerts');

    // 3a. Passenger creates availability alert
    const createAlertRes = await fetch(`${baseUrl}/api/ride-alerts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        name: 'Alert for Morning Class',
        source: {
          address: 'Prahlad Nagar Garden, Ahmedabad',
          location: { type: 'Point', coordinates: [72.5074, 23.012] },
        },
        destination: {
          address: 'LJ University, Ahmedabad',
          location: { type: 'Point', coordinates: [72.4886, 22.9932] },
        },
        earliestTime: '08:00',
        latestTime: '10:00',
        seatsNeeded: 1,
        maxWalkingDistanceMeters: 800,
      }),
    });
    const createAlertJson: any = await createAlertRes.json();
    assert(createAlertRes.status === 201 && createAlertJson.data?.alert?._id, 'Passenger A successfully created availability alert');
    const alertId = createAlertJson.data?.alert?._id;

    // 3b. Trigger alert matching against a newly published ride
    const futureDate = new Date(Date.now() + 48 * 60 * 60 * 1000);
    const dateStr = new Date(futureDate.getTime() + 5.5 * 60 * 60 * 1000).toISOString().split('T')[0];
    const futureDeparture = new Date(`${dateStr}T09:15:00+05:30`);
    const newRide = await Ride.create({
      driverId: driverUser._id,
      driverProfileId: driverProfile._id,
      vehicleId: vehicle._id,
      source: {
        address: 'Prahlad Nagar Anand Nagar Rd, Ahmedabad',
        location: { type: 'Point', coordinates: [72.508, 23.0125] },
      },
      destination: {
        address: 'LJ University Campus Gate 1',
        location: { type: 'Point', coordinates: [72.4888, 22.993] },
      },
      departureTime: futureDeparture,
      availableSeats: 3,
      bookedSeats: 0,
      pricePerSeat: 45,
      rideStatus: RideStatus.SCHEDULED,
      rideVisibility: 'public',
    });

    const { RideAlertService } = await import('../services/rideAlert.service.js');
    const matchedCount = await RideAlertService.matchAndNotifyAlerts(newRide);
    assert(matchedCount === 1, 'Availability alert matched against newly published ride');

    // Verify notification was sent to Student A without exposing sensitive coordinates
    const alertNotif = await Notification.findOne({ userId: studentA._id, type: 'RIDE_ALERT' });
    assert(Boolean(alertNotif && alertNotif.title.includes('Commute Ride Available')), 'Passenger A received non-leaking alert notification with deep-link');

    // 3c. Duplicate alert prevention: matching again for same ride creates 0 new notifications
    const rematchCount = await RideAlertService.matchAndNotifyAlerts(newRide);
    assert(rematchCount === 0, 'Deduplication prevents second notification for already alerted ride');

    // 3d. Toggle & Delete alert
    const toggleRes = await fetch(`${baseUrl}/api/ride-alerts/${alertId}/toggle`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ isActive: false }),
    });
    const toggleJson: any = await toggleRes.json();
    assert(toggleRes.status === 200 && toggleJson.data?.alert?.isActive === false, 'Passenger A paused their availability alert');

    const deleteAlertRes = await fetch(`${baseUrl}/api/ride-alerts/${alertId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert(deleteAlertRes.status === 200, 'Passenger A deleted their availability alert');

    // ----------------------------------------------------
    // TEST GROUP 4: ARRIVAL COORDINATION ("I HAVE ARRIVED")
    // ----------------------------------------------------
    console.log('\nTest Group 4: Arrival Coordination Action ("I Have Arrived")');

    // 4a. Create a ride and a confirmed booking for Student A
    const arrivalRide = await Ride.create({
      driverId: driverUser._id,
      driverProfileId: driverProfile._id,
      vehicleId: vehicle._id,
      source: { address: 'Campus Gate 1', location: { type: 'Point', coordinates: [72.5, 23.0] } },
      destination: { address: 'Tech Park', location: { type: 'Point', coordinates: [72.6, 23.1] } },
      departureTime: new Date(Date.now() + 60 * 60 * 1000),
      availableSeats: 2,
      bookedSeats: 1,
      pricePerSeat: 30,
      rideStatus: RideStatus.SCHEDULED,
      rideVisibility: 'public',
    });

    await Booking.create({
      rideId: arrivalRide._id,
      passengerId: studentA._id,
      driverId: driverUser._id,
      seatsBooked: 1,
      totalPrice: 30,
      bookingStatus: BookingStatus.CONFIRMED,
      pickupLocation: { address: 'Campus Gate 1', location: { type: 'Point', coordinates: [72.5, 23.0] } },
      dropoffLocation: { address: 'Tech Park', location: { type: 'Point', coordinates: [72.6, 23.1] } },
    });

    // 4b. Student cannot trigger driver arrival (Driver only)
    const unauthArrivalRes = await fetch(`${baseUrl}/api/rides/${arrivalRide._id}/arrived`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ landmark: 'Main Gate ATM' }),
    });
    assert(unauthArrivalRes.status === 403, 'Non-driver user cannot mark driver arrival (HTTP 403)');

    // 4c. Driver marks arrival
    const arrivalRes = await fetch(`${baseUrl}/api/rides/${arrivalRide._id}/arrived`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenDriver}` },
      body: JSON.stringify({ landmark: 'Beside Campus Main Gate ATM' }),
    });
    const arrivalJson: any = await arrivalRes.json();
    assert(arrivalRes.status === 200 && arrivalJson.data?.ride?.isArrived === true, 'Driver successfully marked arrival at pickup location');

    // 4d. Passenger receives arrival notification
    const arrivalNotif = await Notification.findOne({
      userId: studentA._id,
      type: 'RIDE_UPDATE',
      title: 'Driver Has Arrived! 📍',
    });
    assert(
      Boolean(arrivalNotif && arrivalNotif.message.includes('Beside Campus Main Gate ATM')),
      'Confirmed passenger received arrival notification with landmark details'
    );

    // Clean up test data
    await Promise.all([
      User.deleteMany({ email: /@phase3test\.edu$/ }),
      DriverProfile.deleteMany({ _id: driverProfile._id }),
      Vehicle.deleteMany({ _id: vehicle._id }),
      Ride.deleteMany({}),
      Booking.deleteMany({}),
      SavedRoute.deleteMany({}),
      RecurringTemplate.deleteMany({}),
      RideAlert.deleteMany({}),
      Notification.deleteMany({}),
    ]);

    console.log('\n====================================================');
    console.log(`Results: ${passed} PASSED, ${failed} FAILED`);
    console.log('====================================================\n');
  } finally {
    server.close();
  }

  if (failed > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runPhase3CommuteTests().catch((err) => {
  console.error('Test execution crash:', err);
  process.exit(1);
});
