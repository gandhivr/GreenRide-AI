import { RideService } from '../services/ride.service.js';
import { User, UserRole } from '../models/user.model.js';
import { DriverProfile, VerificationLifecycleStatus } from '../models/driverProfile.model.js';
import { Vehicle, VehicleVerificationStatus, VehicleType, FuelType } from '../models/vehicle.model.js';
import { Ride } from '../models/ride.model.js';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { assertIsolatedTestDb } from './_testDbGuard.js';

// Never run this script against the dev database (see _testDbGuard.ts).
assertIsolatedTestDb();

dotenv.config();

async function runCorridorMatchingAudit() {
  console.log('🧪 Starting Corridor Route Matching & Waypoint Direction Safety Audit...');

  const mongoUri = process.env.MONGO_URI || process.env.MONGODB_URI;
  if (!mongoUri) throw new Error('Run with an isolated test MONGO_URI');
  await mongoose.connect(mongoUri);

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, desc: string) {
    if (condition) {
      console.log(`  ✅ PASS: ${desc}`);
      passed++;
    } else {
      console.error(`  ❌ FAIL: ${desc}`);
      failed++;
    }
  }

  try {
    // 1. Setup driver and vehicle for test
    let driver = await User.findOne({ email: 'corridor.driver@greenride.ai' });
    if (!driver) {
      driver = await User.create({
        fullName: 'Corridor Driver Test',
        email: 'corridor.driver@greenride.ai',
        password: 'HashedPassword123!',
        passwordHash: 'HashedPassword123!',
        role: UserRole.DRIVER,
        isVerified: true,
        accountStatus: 'active',
      });
    }

    let profile = await DriverProfile.findOne({ userId: driver._id });
    if (!profile) {
      profile = await DriverProfile.create({
        userId: driver._id,
        drivingLicenseNumber: 'GJ01-2024-1234567',
        licenseExpiry: new Date('2030-01-01'),
        verificationStatus: VerificationLifecycleStatus.VERIFIED,
      });
    }

    let vehicle = await Vehicle.findOne({ userId: driver._id });
    if (!vehicle) {
      vehicle = await Vehicle.create({
        userId: driver._id,
        driverProfileId: profile._id,
        company: 'Toyota',
        model: 'Camry',
        licensePlate: 'GJ-01-CR-1234',
        registrationNumber: 'GJ-01-CR-1234',
        vehicleType: VehicleType.FOUR_WHEELER,
        fuelType: FuelType.ELECTRIC,
        seatCapacity: 4,
        verificationStatus: VehicleVerificationStatus.APPROVED,
        rcVerificationStatus: VehicleVerificationStatus.APPROVED,
      });
    }

    // Clean previous test rides
    await Ride.deleteMany({ driverId: driver._id });

    // Scenario A: Create ride A -> B -> C -> D
    // A: LJ Campus Main Gate (72.4888, 22.9975)
    // B: Iscon Cross Roads (72.5120, 23.0270)
    // C: Pakwan Cross Roads (72.5180, 23.0380)
    // D: Gota / Vasant Nagar Township (72.5360, 23.1050)
    const departureTime = new Date(Date.now() + 86400000).toISOString();

    const rideA = await RideService.createRide(driver._id.toString(), {
      vehicleId: vehicle._id.toString(),
      source: { address: 'LJ Campus Main Gate', location: { type: 'Point', coordinates: [72.4888, 22.9975] } },
      destination: { address: 'Gota / Vasant Nagar Township', location: { type: 'Point', coordinates: [72.5360, 23.1050] } },
      intermediateStops: [
        { name: 'Iscon Cross Roads', location: { type: 'Point', coordinates: [72.5120, 23.0270] }, stopOrder: 1 },
        { name: 'Pakwan Cross Roads', location: { type: 'Point', coordinates: [72.5180, 23.0380] }, stopOrder: 2 },
      ],
      departureTime,
      availableSeats: 3,
      pricePerSeat: 0,
      rideVisibility: 'public' as any,
      rideType: 'scheduled' as any,
    });

    console.log('\n--- 1. Forward Corridor Segment Tests (A -> B -> C -> D) ---');
    const dateStr = new Date(new Date(departureTime).getTime()+330*60000).toISOString().split('T')[0];

    // Test A -> B
    const resAB = await RideService.searchRides({ source: 'LJ Campus Main Gate', destination: 'Iscon Cross Roads', departureDate: dateStr });
    assert(resAB.rides.some(r => r._id.toString() === rideA._id.toString()), 'Valid segment A -> B matches ride');

    // Test A -> C
    const resAC = await RideService.searchRides({ source: 'LJ Campus Main Gate', destination: 'Pakwan Cross Roads', departureDate: dateStr });
    assert(resAC.rides.some(r => r._id.toString() === rideA._id.toString()), 'Valid segment A -> C matches ride');

    // Test B -> C
    const resBC = await RideService.searchRides({ source: 'Iscon Cross Roads', destination: 'Pakwan Cross Roads', departureDate: dateStr });
    assert(resBC.rides.some(r => r._id.toString() === rideA._id.toString()), 'Valid segment B -> C matches ride');

    // Test B -> D
    const resBD = await RideService.searchRides({ source: 'Iscon Cross Roads', destination: 'Gota / Vasant Nagar Township', departureDate: dateStr });
    assert(resBD.rides.some(r => r._id.toString() === rideA._id.toString()), 'Valid segment B -> D matches ride');

    // Test C -> D
    const resCD = await RideService.searchRides({ source: 'Pakwan Cross Roads', destination: 'Gota / Vasant Nagar Township', departureDate: dateStr });
    assert(resCD.rides.some(r => r._id.toString() === rideA._id.toString()), 'Valid segment C -> D matches ride');

    console.log('\n--- 2. Reverse Direction Safety Tests ---');
    // Test C -> B (Invalid reverse)
    const resCB = await RideService.searchRides({ source: 'Pakwan Cross Roads', destination: 'Iscon Cross Roads', departureDate: dateStr });
    assert(!resCB.rides.some(r => r._id.toString() === rideA._id.toString()), 'Invalid reverse segment C -> B DOES NOT match ride');

    // Test D -> A (Invalid reverse)
    const resDA = await RideService.searchRides({ source: 'Gota / Vasant Nagar Township', destination: 'LJ Campus Main Gate', departureDate: dateStr });
    assert(!resDA.rides.some(r => r._id.toString() === rideA._id.toString()), 'Invalid reverse segment D -> A DOES NOT match ride');

    console.log('\n--- 3. Edge Cases & Preset Inferences ---');
    const locations = [
      { name: 'LJ Campus Main Gate', coordinates: [72.4888, 22.9975] },
      { name: 'Iscon Cross Roads', coordinates: [72.5120, 23.0270] },
      { name: 'Pakwan Cross Roads', coordinates: [72.5180, 23.0380] },
      { name: 'Gota / Vasant Nagar Township', coordinates: [72.5360, 23.1050] },
    ];
    for (let from = 0; from < 4; from++) for (let to = 0; to < 4; to++) {
      if (from === to) continue;
      const a = locations[from], b = locations[to];
      for (const coordinates of [false, true]) {
        const result = await RideService.searchRides({ source: a.name, destination: b.name, departureDate: dateStr,
          ...(coordinates ? { sourceLng: String(a.coordinates[0]), sourceLat: String(a.coordinates[1]),
            destinationLng: String(b.coordinates[0]), destinationLat: String(b.coordinates[1]), pickupRadius: '100', destinationRadius: '100' } : {}),
        });
        assert(result.rides.some(r => r._id.toString() === rideA._id.toString()) === (from < to),
          `${coordinates ? 'Coordinate' : 'Text'} direction ${from} -> ${to}`);
      }
    }
    const second = await RideService.createRide(driver._id.toString(), {
      vehicleId: vehicle._id.toString(), source: rideA.source, destination: rideA.destination,
      intermediateStops: rideA.intermediateStops, departureTime, availableSeats: 3, pricePerSeat: 0,
    });
    const pageOne = await RideService.searchRides({ source: 'Iscon', destination: 'Pakwan', departureDate: dateStr, limit: '1' });
    const pageTwo = await RideService.searchRides({ source: 'Iscon', destination: 'Pakwan', departureDate: dateStr, limit: '1', page: '2' });
    assert(pageOne.total === 2 && pageOne.pages === 2 && pageTwo.total === 2 && pageOne.rides[0]._id.toString() !== pageTwo.rides[0]._id.toString(), 'Ordered text search paginates with full total');
    await Ride.deleteOne({ _id: second._id });

    // Test Unrelated Location
    const resUnrelated = await RideService.searchRides({ source: 'Maninagar Railway Station', destination: 'SVPI International Airport', departureDate: dateStr });
    assert(!resUnrelated.rides.some(r => r._id.toString() === rideA._id.toString()), 'Unrelated route does not match ride');

    // Test Auto-inferred stops
    const rideAuto = await RideService.createRide(driver._id.toString(), {
      vehicleId: vehicle._id.toString(),
      source: { address: 'LJ Campus Main Gate', location: { type: 'Point', coordinates: [72.4888, 22.9975] } },
      destination: { address: 'Gota Bridge', location: { type: 'Point', coordinates: [72.5380, 23.1020] } },
      departureTime,
      availableSeats: 3,
      pricePerSeat: 0,
      rideVisibility: 'public' as any,
      rideType: 'scheduled' as any,
    });

    assert(rideAuto.intermediateStops.length > 0, 'Auto-infers intermediate stops along route corridor');
    const reverseAuto = await RideService.createRide(driver._id.toString(), {
      vehicleId: vehicle._id.toString(), source: rideAuto.destination, destination: rideAuto.source,
      departureTime, availableSeats: 2,
    });
    const reverseNames = reverseAuto.intermediateStops.map(stop => stop.name);
    assert(reverseNames.indexOf('Pakwan Cross Roads') < reverseNames.indexOf('Iscon Cross Roads'), 'Reverse inferred stops follow travel order');
    const direct = await RideService.createRide(driver._id.toString(), {
      vehicleId: vehicle._id.toString(), source: {address:'Current GPS', location:{type:'Point',coordinates:[80,20]}},
      destination: {address:'Unknown destination',location:{type:'Point',coordinates:[80.1,20.1]}},
      departureTime, availableSeats:2, intermediateStops:[],
    });
    assert(direct.intermediateStops.length===0, 'Explicit direct ride does not infer stops');
    assert(direct.source.address.startsWith('Location (20.00000, 80.00000)'), 'Unknown GPS retains coordinate label instead of false campus landmark');

    // Cleanup
    await Ride.deleteMany({ driverId: driver._id });
    await Vehicle.deleteOne({ _id: vehicle._id });
    await DriverProfile.deleteOne({ _id: profile._id });
    await User.deleteOne({ _id: driver._id });

    console.log(`\n📊 Corridor Matching Audit Summary: ${passed} passed, ${failed} failed.`);
    if (failed > 0) process.exit(1);

  } catch (err: any) {
    console.error('❌ Error during corridor audit:', err);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
  }
}

runCorridorMatchingAudit();
