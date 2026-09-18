import { connectDB } from '../src/config/db.js';
import { Ride } from '../src/models/ride.model.js';

async function updateGpsRides() {
  try {
    await connectDB();
    const rides = await Ride.find({
      $or: [
        { 'destination.address': /current\s*gps|gps\s*location/i },
        { 'source.address': /current\s*gps|gps\s*location/i }
      ]
    });

    console.log(`Found ${rides.length} rides with generic GPS addresses.`);

    for (const ride of rides) {
      if (/current\s*gps|gps\s*location/i.test(ride.destination.address)) {
        ride.destination.address = 'Gota / Vasant Nagar Township';
      }
      if (/current\s*gps|gps\s*location/i.test(ride.source.address)) {
        ride.source.address = 'Gota / Vasant Nagar Township';
      }
      await ride.save();
      console.log(`Updated Ride ${ride._id} destination address to:`, ride.destination.address);
    }

    console.log('✅ Database update complete!');
    process.exit(0);
  } catch (err: any) {
    console.error('Error:', err.message);
    process.exit(1);
  }
}

updateGpsRides();
