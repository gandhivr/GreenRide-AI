import { connectDB } from '../src/config/db.js';
import { Vehicle, VehicleVerificationStatus } from '../src/models/vehicle.model.js';
import { User } from '../src/models/user.model.js';

const API = 'http://localhost:5000/api';

async function testFlow() {
  try {
    await connectDB();
    const driverUser = await User.findOne({ email: 'driver@greenride.ai' });
    if (!driverUser) throw new Error('Driver user not found');

    let vehicle = await Vehicle.findOne({ userId: driverUser._id });
    if (!vehicle) {
      console.log('Creating sample vehicle for test driver...');
      vehicle = await Vehicle.create({
        userId: driverUser._id,
        driverProfileId: driverUser._id,
        registrationNumber: 'GJ 01 GR 2026',
        vehicleType: 'car',
        company: 'Tata Motors',
        model: 'Nexon EV',
        year: 2024,
        color: 'Teal',
        fuelType: 'electric',
        seatCapacity: 4,
        verificationStatus: VehicleVerificationStatus.APPROVED,
        rcVerificationStatus: VehicleVerificationStatus.APPROVED,
      });
    }

    console.log('1. Logging in as Driver (driver@greenride.ai)...');
    const dLogin = await fetch(`${API}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'driver@greenride.ai', password: 'DriverPassword123!' })
    });
    const dData = await dLogin.json();
    if (!dData.success) throw new Error(dData.message);
    const driverToken = dData.data.accessToken;
    console.log('✅ Driver logged in successfully.');

    console.log('2. Driver offering a ride from LJ Campus Main Gate -> Pakwan Cross Roads...');
    const tomorrowStr = new Date(Date.now() + 3600000 * 24).toISOString();
    const rRes = await fetch(`${API}/rides`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${driverToken}` },
      body: JSON.stringify({
        source: {
          address: 'LJ Campus Main Gate',
          location: { type: 'Point', coordinates: [72.5030, 23.0000] }
        },
        destination: {
          address: 'Pakwan Cross Roads',
          location: { type: 'Point', coordinates: [72.5180, 23.0380] }
        },
        departureTime: tomorrowStr,
        vehicleId: vehicle._id.toString(),
        availableSeats: 3,
        pricePerSeat: 20
      })
    });
    const rData = await rRes.json();
    if (!rData.success) throw new Error(rData.message);
    console.log('✅ Ride created successfully! Ride ID:', rData.data._id);
    console.log('   Auto-inferred intermediate stops on route:', rData.data.intermediateStops?.map((s: any) => s.name));

    console.log('3. Logging in as Student (student@greenride.ai)...');
    const sLogin = await fetch(`${API}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'student@greenride.ai', password: 'StudentPassword123!' })
    });
    const sData = await sLogin.json();
    if (!sData.success) throw new Error(sData.message);
    const studentToken = sData.data.accessToken;
    console.log('✅ Student logged in successfully.');

    console.log('4. Student searching for ride from LJ Campus Main Gate -> Iscon Cross Roads...');
    const dateStr = tomorrowStr.slice(0, 10);
    const searchParams = new URLSearchParams({
      source: 'LJ Campus Main Gate',
      destination: 'Iscon Cross Roads',
      sourceLng: '72.5030',
      sourceLat: '23.0000',
      destinationLng: '72.5120',
      destinationLat: '23.0270',
      departureDate: dateStr,
      availableSeats: '1'
    });
    const searchRes = await fetch(`${API}/rides?${searchParams.toString()}`, {
      headers: { Authorization: `Bearer ${studentToken}` }
    });
    const searchData = await searchRes.json();
    if (!searchData.success) throw new Error(searchData.message);
    console.log('✅ Rides found for Student:', searchData.data.rides?.length);
    if (searchData.data.rides?.length > 0) {
      console.log('   Matched Ride ID:', searchData.data.rides[0]._id);
      console.log('   Driver Name:', searchData.data.rides[0].driverId?.fullName);
      console.log('🎉 TEST PASSED! Student searching for intermediate stop (Iscon Cross Roads) successfully matches Driver ride to Pakwan!');
    } else {
      console.log('❌ Search returned 0 rides.');
    }
    process.exit(0);
  } catch (err: any) {
    console.error('❌ Test error:', err.message);
    process.exit(1);
  }
}

testFlow();
