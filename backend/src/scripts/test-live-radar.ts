import { io as ClientIO } from 'socket.io-client';

async function run() {
  const loginPassRes = await fetch('http://localhost:5000/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'student.test@ljuniversity.edu.in', password: 'TestStudent123!' }),
  }).then((r) => r.json());

  const loginDriverRes = await fetch('http://localhost:5000/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'driver.test@ljuniversity.edu.in', password: 'TestDriver123!' }),
  }).then((r) => r.json());

  const passToken = loginPassRes.data.accessToken;
  const driverToken = loginDriverRes.data.accessToken;

  const passSocket = ClientIO('http://localhost:5000', {
    auth: { token: passToken },
    transports: ['websocket'],
  });

  const driverSocket = ClientIO('http://localhost:5000', {
    auth: { token: driverToken },
    transports: ['websocket'],
  });

  passSocket.on('connect', () => {
    console.log('✅ Passenger connected to socket');
    passSocket.emit('join_corridor_radar');
  });

  passSocket.on('joined_corridor_radar', () => {
    console.log('✅ Passenger joined corridor_radar room');
  });

  passSocket.on('live_driver_moved', (data: any) => {
    console.log('🚀 SUCCESS! Passenger received live moving driver on corridor:', {
      driver: data.driverName,
      lat: data.latitude,
      lng: data.longitude,
      heading: data.heading,
      speed: data.speed,
      seats: data.availableSeats,
      model: data.vehicleModel,
    });
    passSocket.disconnect();
    driverSocket.disconnect();
    process.exit(0);
  });

  driverSocket.on('connect', () => {
    console.log('✅ Driver connected to socket');
    setTimeout(() => {
      console.log('📡 Driver emitting live GPS update on road...');
      driverSocket.emit('driver_location_emit', {
        // Pass a ride owned by driver.test@ljuniversity.edu.in: `npx tsx src/scripts/test-live-radar.ts <rideId>`
        rideId: process.argv[2] || process.env.RADAR_RIDE_ID || '',
        latitude: 23.0395,
        longitude: 72.519,
        heading: 45,
        speed: 35,
        accuracyMeters: 5,
      });
    }, 600);
  });

  setTimeout(() => {
    console.log('Timeout reached');
    process.exit(1);
  }, 8000);
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});

