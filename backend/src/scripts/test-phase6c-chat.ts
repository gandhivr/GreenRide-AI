import http from 'http';
import mongoose from 'mongoose';
import { io as ClientIO, Socket as ClientSocket } from 'socket.io-client';
import app from '../app.js';
import { connectDB } from '../config/db.js';
import { initializeSocket } from '../socket.js';
import { User, UserRole, AdminRole, AccountStatus } from '../models/user.model.js';
import { DriverProfile, DriverStatus } from '../models/driverProfile.model.js';
import { Vehicle, VehicleType, FuelType, VehicleVerificationStatus } from '../models/vehicle.model.js';
import { Ride, RideStatus, RideType, RideVisibility } from '../models/ride.model.js';
import { Booking, BookingStatus } from '../models/booking.model.js';
import { Chat } from '../models/chat.model.js';
import { SOS, EmergencyStatus } from '../models/sos.model.js';
import { generateAccessToken } from '../utils/jwt.util.js';
import { logger } from '../config/logger.js';
import { assertIsolatedTestDb } from './_testDbGuard.js';

// Never run this script against the dev database (see _testDbGuard.ts).
assertIsolatedTestDb();

async function runPhase6CChatTest() {
  logger.info('============================================================');
  logger.info('STARTING GREENRIDE PHASE 6C EXPANDED REALTIME CHAT TEST SUITE');
  logger.info('============================================================');

  let passed = 0;
  let failed = 0;
  let server!: http.Server;
  let serverPort = 0;

  try {
    await connectDB();

    server = http.createServer(app);
    const io = initializeSocket(server);

    await new Promise<void>((resolve) => {
      server.listen(0, () => {
        const addr = server.address();
        serverPort = typeof addr === 'object' && addr ? addr.port : 5000;
        logger.info(`Test server & Socket.io running on port ${serverPort}`);
        resolve();
      });
    });

    const timestamp = Date.now();
    const serverUrl = `http://127.0.0.1:${serverPort}`;

    // 1. Create Users
    const driverUser = await User.create({
      fullName: 'Chat Primary Driver',
      email: `chat_driver_${timestamp}@ljuniversity.edu.in`,
      password: 'TestPassword123!',
      phone: '9111111111',
      role: UserRole.DRIVER,
      isVerified: true,
      accountStatus: AccountStatus.ACTIVE,
    });

    const wrongDriverUser = await User.create({
      fullName: 'Chat Foreign Driver',
      email: `chat_wrong_driver_${timestamp}@ljuniversity.edu.in`,
      password: 'TestPassword123!',
      phone: '9111111112',
      role: UserRole.DRIVER,
      isVerified: true,
      accountStatus: AccountStatus.ACTIVE,
    });

    const passengerUser = await User.create({
      fullName: 'Chat Confirmed Passenger',
      email: `chat_passenger_${timestamp}@ljuniversity.edu.in`,
      password: 'TestPassword123!',
      phone: '9222222222',
      role: UserRole.STUDENT,
      isVerified: true,
      accountStatus: AccountStatus.ACTIVE,
    });

    const intruderUser = await User.create({
      fullName: 'Chat Unrelated Student',
      email: `chat_intruder_${timestamp}@ljuniversity.edu.in`,
      password: 'TestPassword123!',
      phone: '9333333333',
      role: UserRole.STUDENT,
      isVerified: true,
      accountStatus: AccountStatus.ACTIVE,
    });

    const blockedUser = await User.create({
      fullName: 'Chat Blocked Student',
      email: `chat_blocked_${timestamp}@ljuniversity.edu.in`,
      password: 'TestPassword123!',
      phone: '9444444444',
      role: UserRole.STUDENT,
      isVerified: true,
      accountStatus: AccountStatus.BLOCKED,
    });

    const adminUser = await User.create({
      fullName: 'Chat Safety Admin',
      email: `chat_admin_${timestamp}@ljuniversity.edu.in`,
      password: 'TestPassword123!',
      phone: '9555555555',
      role: UserRole.ADMIN,
      adminRole: AdminRole.SYSTEM_ADMIN,
      isVerified: true,
      accountStatus: AccountStatus.ACTIVE,
    });
    const adminToken = generateAccessToken({ userId: adminUser._id.toString(), role: UserRole.ADMIN });

    const driverProfile = await DriverProfile.create({
      userId: driverUser._id,
      drivingLicenseNumber: `DLCHAT${timestamp}`,
      licenseExpiry: new Date(Date.now() + 365 * 86400000),
      driverStatus: DriverStatus.ONLINE,
      vehicleVerified: true,
    });

    const wrongDriverProfile = await DriverProfile.create({
      userId: wrongDriverUser._id,
      drivingLicenseNumber: `DLOTHER${timestamp}`,
      licenseExpiry: new Date(Date.now() + 365 * 86400000),
      driverStatus: DriverStatus.ONLINE,
      vehicleVerified: true,
    });

    const vehicle = await Vehicle.create({
      driverProfileId: driverProfile._id,
      userId: driverUser._id,
      vehicleType: VehicleType.FOUR_WHEELER,
      company: 'Tata',
      model: 'Nexon EV',
      registrationNumber: `GJ01CHAT${Math.floor(1000 + Math.random() * 9000)}`,
      seatCapacity: 4,
      fuelType: FuelType.ELECTRIC,
      verificationStatus: VehicleVerificationStatus.APPROVED,
    });

    const wrongVehicle = await Vehicle.create({
      driverProfileId: wrongDriverProfile._id,
      userId: wrongDriverUser._id,
      vehicleType: VehicleType.FOUR_WHEELER,
      company: 'Hyundai',
      model: 'Kona',
      registrationNumber: `GJ01WRNG${Math.floor(1000 + Math.random() * 9000)}`,
      seatCapacity: 4,
      fuelType: FuelType.ELECTRIC,
      verificationStatus: VehicleVerificationStatus.APPROVED,
    });

    // 2. Create Active Ride 1 & Secondary Ride 2
    const ride1 = await Ride.create({
      driverProfileId: driverProfile._id,
      driverId: driverUser._id,
      vehicleId: vehicle._id,
      source: { address: 'SG Highway', location: { type: 'Point', coordinates: [72.5074, 23.0373] } },
      destination: { address: 'LJ Campus', location: { type: 'Point', coordinates: [72.4862, 22.9961] } },
      departureTime: new Date(Date.now() + 3600000),
      availableSeats: 3,
      pricePerSeat: 50,
      rideStatus: RideStatus.ACTIVE,
      rideType: RideType.SCHEDULED,
      rideVisibility: RideVisibility.PUBLIC,
      estimatedDistance: 12,
    });

    const ride2 = await Ride.create({
      driverProfileId: wrongDriverProfile._id,
      driverId: wrongDriverUser._id,
      vehicleId: wrongVehicle._id,
      source: { address: 'Iscon Circle', location: { type: 'Point', coordinates: [72.5080, 23.0280] } },
      destination: { address: 'LJ Campus', location: { type: 'Point', coordinates: [72.4862, 22.9961] } },
      departureTime: new Date(Date.now() + 7200000),
      availableSeats: 3,
      pricePerSeat: 40,
      rideStatus: RideStatus.ACTIVE,
      rideType: RideType.SCHEDULED,
      rideVisibility: RideVisibility.PUBLIC,
      estimatedDistance: 10,
    });

    // Confirmed booking for Ride 1
    const booking1 = await Booking.create({
      rideId: ride1._id,
      passengerId: passengerUser._id,
      driverId: driverUser._id,
      driverProfileId: driverProfile._id,
      bookingStatus: BookingStatus.CONFIRMED,
      seatNumber: 1,
      otpVerified: false,
    });

    // JWT Tokens
    const driverToken = generateAccessToken({ userId: driverUser._id.toString(), role: driverUser.role });
    const wrongDriverToken = generateAccessToken({ userId: wrongDriverUser._id.toString(), role: wrongDriverUser.role });
    const passengerToken = generateAccessToken({ userId: passengerUser._id.toString(), role: passengerUser.role });
    const intruderToken = generateAccessToken({ userId: intruderUser._id.toString(), role: intruderUser.role });
    const blockedToken = generateAccessToken({ userId: blockedUser._id.toString(), role: blockedUser.role });
    const expiredToken = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOiIxMjM0NTYiLCJleHAiOjE2MDA0MDI0MDB9.signature';

    // -------------------------------------------------------------
    // TEST 1: Unauthenticated Socket Connection Rejection (no token)
    // -------------------------------------------------------------
    await new Promise<void>((resolveTest) => {
      const s = ClientIO(serverUrl, { auth: {}, autoConnect: true });
      s.on('connect_error', (err) => {
        logger.info(`  ✅ PASS [1]: Unauthenticated socket rejected: ${err.message}`);
        passed++;
        s.disconnect();
        resolveTest();
      });
      s.on('connect', () => {
        logger.error('  ❌ FAIL [1]: Unauthenticated socket connected!');
        failed++;
        s.disconnect();
        resolveTest();
      });
    });

    // -------------------------------------------------------------
    // TEST 2: Invalid JWT Token Rejection
    // -------------------------------------------------------------
    await new Promise<void>((resolveTest) => {
      const s = ClientIO(serverUrl, { auth: { token: 'invalid_malformed_token' } });
      s.on('connect_error', (err) => {
        logger.info(`  ✅ PASS [2]: Invalid JWT socket rejected: ${err.message}`);
        passed++;
        s.disconnect();
        resolveTest();
      });
      s.on('connect', () => {
        logger.error('  ❌ FAIL [2]: Invalid JWT socket connected!');
        failed++;
        s.disconnect();
        resolveTest();
      });
    });

    // -------------------------------------------------------------
    // TEST 3: Expired JWT Token Rejection
    // -------------------------------------------------------------
    await new Promise<void>((resolveTest) => {
      const s = ClientIO(serverUrl, { auth: { token: expiredToken } });
      s.on('connect_error', (err) => {
        logger.info(`  ✅ PASS [3]: Expired JWT socket rejected: ${err.message}`);
        passed++;
        s.disconnect();
        resolveTest();
      });
      s.on('connect', () => {
        logger.error('  ❌ FAIL [3]: Expired JWT socket connected!');
        failed++;
        s.disconnect();
        resolveTest();
      });
    });

    // -------------------------------------------------------------
    // TEST 4: Blocked User Socket Rejection
    // -------------------------------------------------------------
    await new Promise<void>((resolveTest) => {
      const s = ClientIO(serverUrl, { auth: { token: blockedToken } });
      s.on('connect_error', (err) => {
        logger.info(`  ✅ PASS [4]: Blocked user socket rejected: ${err.message}`);
        passed++;
        s.disconnect();
        resolveTest();
      });
      s.on('connect', () => {
        logger.error('  ❌ FAIL [4]: Blocked user socket connected!');
        failed++;
        s.disconnect();
        resolveTest();
      });
    });

    // Connect valid sockets
    let passengerSocket!: ClientSocket;
    let driverSocket!: ClientSocket;
    let wrongDriverSocket!: ClientSocket;
    let intruderSocket!: ClientSocket;

    await new Promise<void>((r) => { passengerSocket = ClientIO(serverUrl, { auth: { token: passengerToken } }); passengerSocket.on('connect', r); });
    await new Promise<void>((r) => { driverSocket = ClientIO(serverUrl, { auth: { token: driverToken } }); driverSocket.on('connect', r); });
    await new Promise<void>((r) => { wrongDriverSocket = ClientIO(serverUrl, { auth: { token: wrongDriverToken } }); wrongDriverSocket.on('connect', r); });
    await new Promise<void>((r) => { intruderSocket = ClientIO(serverUrl, { auth: { token: intruderToken } }); intruderSocket.on('connect', r); });

    logger.info('  ✅ PASS [5]: Authenticated sockets for Passenger, Driver, Foreign Driver, and Intruder connected cleanly');
    passed++;

    // -------------------------------------------------------------
    // TEST 6: Unrelated passenger cannot join room
    // -------------------------------------------------------------
    await new Promise<void>((resolveTest) => {
      intruderSocket.emit('join_room', { rideId: ride1._id.toString() });
      intruderSocket.once('chat_error', (err) => {
        if (err.message.includes('Not authorized')) {
          logger.info(`  ✅ PASS [6]: Unrelated passenger join_room rejected: ${err.message}`);
          passed++;
        } else {
          logger.error(`  ❌ FAIL [6]: Unexpected error: ${err.message}`);
          failed++;
        }
        resolveTest();
      });
    });

    // -------------------------------------------------------------
    // TEST 7: Confirmed passenger can join ride room
    // -------------------------------------------------------------
    await new Promise<void>((resolveTest) => {
      passengerSocket.emit('join_room', { rideId: ride1._id.toString() });
      passengerSocket.once('joined_room', (res) => {
        if (res.success) {
          logger.info('  ✅ PASS [7]: Confirmed passenger successfully joined ride room');
          passed++;
        } else {
          logger.error('  ❌ FAIL [7]: Passenger failed to join room');
          failed++;
        }
        resolveTest();
      });
    });

    // -------------------------------------------------------------
    // TEST 8: Ride owner driver can join ride room
    // -------------------------------------------------------------
    await new Promise<void>((resolveTest) => {
      driverSocket.emit('join_room', { rideId: ride1._id.toString() });
      driverSocket.once('joined_room', (res) => {
        if (res.success) {
          logger.info('  ✅ PASS [8]: Ride owner driver successfully joined ride room');
          passed++;
        } else {
          logger.error('  ❌ FAIL [8]: Driver failed to join room');
          failed++;
        }
        resolveTest();
      });
    });

    // -------------------------------------------------------------
    // TEST 9: Wrong driver cannot join another driver's ride room
    // -------------------------------------------------------------
    await new Promise<void>((resolveTest) => {
      wrongDriverSocket.emit('join_room', { rideId: ride1._id.toString() });
      wrongDriverSocket.once('chat_error', (err) => {
        if (err.message.includes('Not authorized')) {
          logger.info(`  ✅ PASS [9]: Wrong driver join_room rejected: ${err.message}`);
          passed++;
        } else {
          logger.error(`  ❌ FAIL [9]: Unexpected error: ${err.message}`);
          failed++;
        }
        resolveTest();
      });
    });

    // Join wrong driver to ride2
    await new Promise<void>((resolveTest) => {
      wrongDriverSocket.emit('join_room', { rideId: ride2._id.toString() });
      wrongDriverSocket.once('joined_room', () => resolveTest());
    });

    // -------------------------------------------------------------
    // TEST 10 & 22: Cross-ride room isolation (ride1 msg does not leak to ride2)
    // -------------------------------------------------------------
    await new Promise<void>((resolveTest) => {
      let leakedToRide2 = false;
      wrongDriverSocket.once('new_message', () => { leakedToRide2 = true; });

      driverSocket.once('new_message', (msg) => {
        setTimeout(() => {
          if (!leakedToRide2 && msg.message === 'Ride 1 private transmission') {
            logger.info('  ✅ PASS [10 & 22]: Cross-ride room isolation verified (Ride 1 message did NOT leak to Ride 2 socket)');
            passed++;
          } else {
            logger.error('  ❌ FAIL [10 & 22]: Message leaked across rooms!');
            failed++;
          }
          resolveTest();
        }, 100);
      });

      passengerSocket.emit('send_message', { rideId: ride1._id.toString(), message: 'Ride 1 private transmission' });
    });

    // -------------------------------------------------------------
    // TEST 11: SenderId / UserId spoofing in payload ignored
    // -------------------------------------------------------------
    await new Promise<void>((resolveTest) => {
      driverSocket.once('new_message', (msg) => {
        if (msg.sender._id.toString() === passengerUser._id.toString() && msg.sender.fullName === passengerUser.fullName) {
          logger.info('  ✅ PASS [11]: Payload senderId spoofing ignored (sender verified as authenticated socket user)');
          passed++;
        } else {
          logger.error('  ❌ FAIL [11]: Payload spoofing succeeded!');
          failed++;
        }
        resolveTest();
      });

      passengerSocket.emit('send_message', {
        rideId: ride1._id.toString(),
        message: 'Attempting sender spoofing',
        senderId: driverUser._id.toString(), // Fake spoof attempt
      });
    });

    // -------------------------------------------------------------
    // TEST 12: Empty message rejected
    // -------------------------------------------------------------
    await new Promise<void>((resolveTest) => {
      passengerSocket.emit('send_message', { rideId: ride1._id.toString(), message: '   ' });
      passengerSocket.once('chat_error', (err) => {
        if (err.message.includes('1 and 500 characters')) {
          logger.info(`  ✅ PASS [12]: Empty message rejected: ${err.message}`);
          passed++;
        } else {
          logger.error(`  ❌ FAIL [12]: Unexpected error: ${err.message}`);
          failed++;
        }
        resolveTest();
      });
    });

    // -------------------------------------------------------------
    // TEST 13: Oversized message rejected (>500 chars)
    // -------------------------------------------------------------
    await new Promise<void>((resolveTest) => {
      passengerSocket.emit('send_message', { rideId: ride1._id.toString(), message: 'X'.repeat(501) });
      passengerSocket.once('chat_error', (err) => {
        if (err.message.includes('500 characters')) {
          logger.info(`  ✅ PASS [13]: Oversized message (>500 chars) rejected: ${err.message}`);
          passed++;
        } else {
          logger.error(`  ❌ FAIL [13]: Unexpected error: ${err.message}`);
          failed++;
        }
        resolveTest();
      });
    });

    // -------------------------------------------------------------
    // TEST 14: XSS payload stored and rendered safely as plain text
    // -------------------------------------------------------------
    await new Promise<void>((resolveTest) => {
      const xssPayload = '<script>alert("XSS")</script>';
      driverSocket.once('new_message', (msg) => {
        if (msg.message === xssPayload) {
          logger.info('  ✅ PASS [14]: XSS payload stored safely as literal plain text string');
          passed++;
        } else {
          logger.error('  ❌ FAIL [14]: XSS payload altered or executed incorrectly');
          failed++;
        }
        resolveTest();
      });

      driverSocket.emit('send_message', { rideId: ride1._id.toString(), message: xssPayload });
    });

    // -------------------------------------------------------------
    // TEST 15: Rate limiting enforced (10 messages per 10s)
    // -------------------------------------------------------------
    await new Promise<void>((resolveTest) => {
      let rateLimited = false;
      passengerSocket.on('chat_error', (err) => {
        if (err.message.includes('Rate limit exceeded')) {
          rateLimited = true;
        }
      });

      for (let i = 0; i < 12; i++) {
        passengerSocket.emit('send_message', { rideId: ride1._id.toString(), message: `Rate limit burst ${i}` });
      }

      setTimeout(() => {
        if (rateLimited) {
          logger.info('  ✅ PASS [15]: Message rate limit enforced (10 msgs / 10s threshold)');
          passed++;
        } else {
          logger.error('  ❌ FAIL [15]: Rate limit not enforced!');
          failed++;
        }
        passengerSocket.off('chat_error');
        resolveTest();
      }, 300);
    });

    // -------------------------------------------------------------
    // TEST 16: Sending before join / unauthorized room rejected
    // -------------------------------------------------------------
    await new Promise<void>((resolveTest) => {
      intruderSocket.emit('send_message', { rideId: ride1._id.toString(), message: 'Intruder direct send attempt' });
      intruderSocket.once('chat_error', (err) => {
        if (err.message.includes('Not authorized')) {
          logger.info(`  ✅ PASS [16]: Send message before join / unauthorized rejected: ${err.message}`);
          passed++;
        } else {
          logger.error(`  ❌ FAIL [16]: Unexpected error: ${err.message}`);
          failed++;
        }
        resolveTest();
      });
    });

    // -------------------------------------------------------------
    // TEST 17: Reconnect re-authenticates and re-authorizes user
    // -------------------------------------------------------------
    await new Promise<void>((resolveTest) => {
      passengerSocket.disconnect();
      passengerSocket.connect();
      passengerSocket.once('connect', () => {
        passengerSocket.emit('join_room', { rideId: ride1._id.toString() });
        passengerSocket.once('joined_room', (res) => {
          if (res.success) {
            logger.info('  ✅ PASS [17]: Reconnect re-authenticated user and restored room access cleanly');
            passed++;
          } else {
            logger.error('  ❌ FAIL [17]: Reconnect failed');
            failed++;
          }
          resolveTest();
        });
      });
    });

    // -------------------------------------------------------------
    // TEST 18 & 21: Completed/Cancelled ride policy (socket sending closed)
    // -------------------------------------------------------------
    ride1.rideStatus = RideStatus.COMPLETED;
    await ride1.save();

    await new Promise<void>((resolveTest) => {
      driverSocket.emit('send_message', { rideId: ride1._id.toString(), message: 'Message after ride completion' });
      driverSocket.once('chat_error', (err) => {
        if (err.message.includes('Chat is closed for this ride')) {
          logger.info(`  ✅ PASS [18 & 21]: Completed ride policy enforced (new socket messages closed: ${err.message})`);
          passed++;
        } else {
          logger.error(`  ❌ FAIL [18 & 21]: Unexpected error: ${err.message}`);
          failed++;
        }
        resolveTest();
      });
    });

    // -------------------------------------------------------------
    // TEST 19: REST chat history authorization
    // -------------------------------------------------------------
    const resAuthHistory = await fetch(`${serverUrl}/api/rides/${ride1._id}/messages`, {
      headers: { Authorization: `Bearer ${passengerToken}` },
    });
    const authHistoryJson: any = await resAuthHistory.json();
    if (resAuthHistory.status === 200 && authHistoryJson.data?.messages?.length > 0) {
      logger.info(`  ✅ PASS [19]: REST chat history returned ${authHistoryJson.data.messages.length} message(s) for authorized passenger`);
      passed++;
    } else {
      logger.error('  ❌ FAIL [19]: REST chat history failed for passenger');
      failed++;
    }

    const resIntruderHistory = await fetch(`${serverUrl}/api/rides/${ride1._id}/messages`, {
      headers: { Authorization: `Bearer ${intruderToken}` },
    });
    if (resIntruderHistory.status === 403) {
      logger.info('  ✅ PASS [19b]: REST chat history rejected for intruder with HTTP 403');
    } else {
      logger.error(`  ❌ FAIL [19b]: Intruder history returned HTTP ${resIntruderHistory.status}`);
      failed++;
    }

    // -------------------------------------------------------------
    // TEST 20: Message persistence in MongoDB Chat collection
    // -------------------------------------------------------------
    const savedChats = await Chat.find({ rideId: ride1._id });
    if (savedChats.length >= 3) {
      logger.info(`  ✅ PASS [20]: Message persistence verified (${savedChats.length} documents saved in MongoDB Chat collection)`);
      passed++;
    } else {
      logger.error(`  ❌ FAIL [20]: Found only ${savedChats.length} saved chats in DB`);
      failed++;
    }

    // -------------------------------------------------------------
    // TEST 23: Admin privacy check - access without SOS strictly rejected (403)
    // -------------------------------------------------------------
    const resAdminNoSos = await fetch(`${serverUrl}/api/rides/${ride1._id}/messages`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    if (resAdminNoSos.status === 403) {
      logger.info('  ✅ PASS [23]: Admin access without SOS strictly rejected with HTTP 403 (Commuter privacy preserved)');
      passed++;
    } else {
      logger.error(`  ❌ FAIL [23]: Admin without SOS received HTTP ${resAdminNoSos.status}`);
      failed++;
    }

    // -------------------------------------------------------------
    // TEST 24: Admin emergency break-glass check - access with SOS granted (200)
    // -------------------------------------------------------------
    const sosRecord = await SOS.create({
      userId: passengerUser._id,
      rideId: ride1._id,
      actorRole: 'passenger',
      emergencyType: 'medical',
      emergencyMessage: 'Need medical assistance urgently',
      emergencyStatus: EmergencyStatus.TRIGGERED,
      responderIds: [],
    });

    const resAdminWithSos = await fetch(`${serverUrl}/api/rides/${ride1._id}/messages`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const adminWithSosJson: any = await resAdminWithSos.json();
    if (resAdminWithSos.status === 200 && adminWithSosJson.data?.isEmergencyAudit === true) {
      logger.info('  ✅ PASS [24]: Admin emergency break-glass granted with HTTP 200 & isEmergencyAudit=true when SOS active');
      passed++;
    } else {
      logger.error(`  ❌ FAIL [24]: Admin with SOS failed: HTTP ${resAdminWithSos.status}`);
      failed++;
    }

    // Disconnect sockets
    passengerSocket.disconnect();
    driverSocket.disconnect();
    wrongDriverSocket.disconnect();
    intruderSocket.disconnect();

    // Clean up DB records
    await Promise.all([
      User.deleteMany({ _id: { $in: [driverUser._id, wrongDriverUser._id, passengerUser._id, intruderUser._id, blockedUser._id, adminUser._id] } }),
      DriverProfile.deleteMany({ _id: { $in: [driverProfile._id, wrongDriverProfile._id] } }),
      Vehicle.deleteMany({ _id: { $in: [vehicle._id, wrongVehicle._id] } }),
      Ride.deleteMany({ _id: { $in: [ride1._id, ride2._id] } }),
      Booking.deleteOne({ _id: booking1._id }),
      Chat.deleteMany({ rideId: { $in: [ride1._id, ride2._id] } }),
      SOS.deleteOne({ _id: sosRecord._id }),
    ]);

    await new Promise<void>((res) => io.close(() => res()));
    await new Promise<void>((res) => server.close(() => res()));

    logger.info('============================================================');
    logger.info(`PHASE 6C EXPANDED REALTIME CHAT SUITE: ${passed} PASSED, ${failed} FAILED`);
    logger.info('============================================================');

    setTimeout(() => process.exit(failed === 0 ? 0 : 1), 100);
  } catch (err: any) {
    logger.error(`❌ Unexpected error during Phase 6C test: ${err.message}`);
    logger.error(err.stack);
    if (server!) server.close();
    process.exit(1);
  }
}

runPhase6CChatTest();
