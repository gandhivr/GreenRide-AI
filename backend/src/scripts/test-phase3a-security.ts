import assert from 'node:assert/strict';
import express from 'express';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { User, UserRole, AccountStatus } from '../models/user.model.js';
import { DriverProfile, VerificationLifecycleStatus as VS } from '../models/driverProfile.model.js';
import { Vehicle, VehicleVerificationStatus as VVS } from '../models/vehicle.model.js';
import { Ride, RideStatus } from '../models/ride.model.js';
import { Booking } from '../models/booking.model.js';
import { RideService } from '../services/ride.service.js';
import rideRoutes from '../routes/ride.routes.js';
import rideExecutionRoutes from '../routes/rideExecution.routes.js';
import { generateAccessToken } from '../utils/jwt.util.js';
import { assertIsolatedTestDb } from './_testDbGuard.js';

// Never run this script against the dev database (see _testDbGuard.ts).
assertIsolatedTestDb();

async function main() {
  await mongoose.connect(env.MONGO_URI);
  const app = express(); app.use(express.json()); app.use('/api/rides', rideRoutes); app.use('/api', rideExecutionRoutes);
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  const address = server.address() as { port: number };
  const base = `http://127.0.0.1:${address.port}/api/rides`;
  const ids: mongoose.Types.ObjectId[] = [];
  let passed = 0;
  const test = async (name: string, fn: () => Promise<void>) => { await fn(); console.log(`PASS ${++passed}: ${name}`); };
  async function user(role = UserRole.DRIVER) { const u = await User.create({ fullName: 'Phase3 Security', email: `ride-${new mongoose.Types.ObjectId()}@example.edu`, password: 'Test-password-123', role, isVerified: true, accountStatus: AccountStatus.ACTIVE }); ids.push(u._id); return u; }
  async function profile(userId: mongoose.Types.ObjectId) { return DriverProfile.create({ userId, drivingLicenseNumber: `TEST${userId}`, licenseExpiry: new Date(Date.now()+86400000*365), verificationStatus: VS.VERIFIED }); }
  async function vehicle(userId: mongoose.Types.ObjectId, profileId: mongoose.Types.ObjectId) { return Vehicle.create({ userId, driverProfileId: profileId, vehicleType: 'four_wheeler', company: 'Test', model: 'Car', registrationNumber: `TEST${userId}`, seatCapacity: 4, fuelType: 'petrol', verificationStatus: VVS.APPROVED, rcVerificationStatus: VVS.APPROVED, rcDocumentFront: 'PRIVATE_RC', ownerName: 'PRIVATE_OWNER' }); }
  async function request(u: any, path: string, method='GET', body?: unknown) { const response = await fetch(base+path, { method, headers: { 'Content-Type':'application/json', ...(u ? { Authorization:`Bearer ${generateAccessToken({userId:u._id.toString(), role:u.role})}` } : {}) }, ...(body ? {body:JSON.stringify(body)} : {}) }); const text = await response.text(); let jsonBody: any = null; try { jsonBody = JSON.parse(text); } catch { jsonBody = text; } return { status: response.status, body: jsonBody }; }
  try {
    const a = await user(), b = await user(), passenger = await user(UserRole.STUDENT);
    const pa = await profile(a._id), pb = await profile(b._id);
    const va = await vehicle(a._id,pa._id), vb = await vehicle(b._id,pb._id);
    const payload = { vehicleId:va._id.toString(), source:{address:'Security test pickup',location:{type:'Point' as const,coordinates:[72.5,23.0] as [number,number]}}, destination:{address:'Security test destination',location:{type:'Point' as const,coordinates:[72.6,23.1] as [number,number]}}, departureTime:new Date(Date.now()+86400000).toISOString(), availableSeats:3 };
    let rideId='';
    await test('verified driver creates; identity and status injection ignored',async()=>{ const r=await request(a,'','POST',{...payload,driverId:b._id,driverProfileId:pb._id,rideStatus:'completed',bookedSeats:99,isDeleted:true}); assert.equal(r.status,201); rideId=r.body.data.ride._id; assert.equal(r.body.data.ride.driverId,a._id.toString()); assert.equal(r.body.data.ride.rideStatus,'upcoming'); assert.equal(r.body.data.ride.bookedSeats,0); });
    await test('unauthenticated create denied',async()=>{ assert.equal((await request(null,'','POST',payload)).status,401); });
    await test('passenger denied',async()=>{ assert.equal((await request(passenger,'','POST',payload)).status,403); });
    for (const state of Object.values(VS).filter(s=>s!==VS.VERIFIED)) await test(`${state} denied create and management`,async()=>{ await DriverProfile.updateOne({_id:pa._id},{$set:{verificationStatus:state}}); for (const [path,method,body] of [['','POST',payload],['/my','GET',undefined],[`/${rideId}`,'PATCH',{availableSeats:2}],[`/${rideId}/cancel`,'PATCH',undefined],[`/${rideId}/start`,'PATCH',undefined]] as const) assert.equal((await request(a,path,method,body)).status,403); });
    await DriverProfile.updateOne({_id:pa._id},{$set:{verificationStatus:VS.VERIFIED}});
    for (const state of [AccountStatus.SUSPENDED,AccountStatus.BLOCKED,AccountStatus.DEACTIVATED]) await test(`${state} overrides verified driver`,async()=>{ await User.updateOne({_id:a._id},{$set:{accountStatus:state}}); for (const [path,method,body] of [['','POST',payload],['/my','GET',undefined],[`/my/${rideId}`,'GET',undefined],[`/${rideId}`,'PATCH',{availableSeats:2}],[`/${rideId}/cancel`,'PATCH',undefined]] as const) assert.equal((await request(a,path,method,body)).status,403); assert.equal((await request(passenger,`/${rideId}`)).status,404); });
    await User.updateOne({_id:a._id},{$set:{accountStatus:AccountStatus.ACTIVE}});
    await test('foreign vehicle denied',async()=>{ assert.equal((await request(a,'','POST',{...payload,vehicleId:vb._id})).status,400); });
    await test('unapproved vehicle denied on create and edit',async()=>{ await Vehicle.updateOne({_id:va._id},{$set:{rcVerificationStatus:VVS.PENDING}}); assert.equal((await request(a,'','POST',payload)).status,400); assert.equal((await request(a,`/${rideId}`,'PATCH',{availableSeats:2})).status,400); await Vehicle.updateOne({_id:va._id},{$set:{rcVerificationStatus:VVS.APPROVED}}); });
    for (const seats of [0,-1,1.5,5,9]) await test(`invalid or over-capacity seats ${seats}`,async()=>{ assert.equal((await request(a,'','POST',{...payload,availableSeats:seats})).status,400); assert.equal((await request(a,`/${rideId}`,'PATCH',{availableSeats:seats})).status,400); });
    await test('past departure rejected',async()=>{ assert.equal((await request(a,'','POST',{...payload,departureTime:new Date(Date.now()-1000).toISOString()})).status,400); });
    await test('identical and invalid locations rejected',async()=>{ assert.equal((await request(a,'','POST',{...payload,destination:payload.source})).status,400); assert.equal((await request(a,'','POST',{...payload,source:{...payload.source,address:'   '}})).status,400); assert.equal((await request(a,`/${rideId}`,'PATCH',{destination:payload.source})).status,400); });
    await test('own list and private details scoped to owner',async()=>{ assert.equal((await request(a,'/my')).body.data.rides.length,1); assert.equal((await request(b,'/my')).body.data.rides.length,0); assert.equal((await request(b,`/my/${rideId}`)).status,404); assert.equal((await request(a,`/my/${rideId}`)).status,200); });
    await test('IDOR update and cancel denied',async()=>{ assert.equal((await request(b,`/${rideId}`,'PATCH',{availableSeats:2})).status,404); assert.equal((await request(b,`/${rideId}/cancel`,'PATCH')).status,404); });
    await test('own edit allowed; protected fields ignored',async()=>{ const r=await request(a,`/${rideId}`,'PATCH',{availableSeats:2,driverId:b._id,rideStatus:'completed',isDeleted:true}); assert.equal(r.status,200); assert.equal(r.body.data.ride.driverId,a._id.toString()); assert.equal(r.body.data.ride.rideStatus,'upcoming'); assert.equal(r.body.data.ride.availableSeats,2); });
    await test('public response safe and structurally searchable',async()=>{ const r=await request(passenger,`/${rideId}`); assert.equal(r.status,200); const text=JSON.stringify(r.body); for(const key of ['drivingLicenseNumber','rcDocumentFront','ownerName','email','phone','enrollmentNumber','studentMasterRecordId','verificationChecks']) assert.equal(text.includes(`"${key}"`),false,key); assert.equal(r.body.data.ride.source.location.type,'Point'); const search=await request(passenger,'?source=Security%20test'); assert(search.body.data.rides.some((r:any)=>r._id===rideId)); });
    await test('merged arrival validation',async()=>{ assert.equal((await request(a,`/${rideId}`,'PATCH',{arrivalTime:new Date(Date.now()+1000).toISOString()})).status,400); });
    await test('booking guard',async()=>{ await Booking.create({rideId,passengerId:passenger._id,driverId:a._id,rideOTP:'123456'}); assert.equal((await request(a,`/${rideId}`,'PATCH',{availableSeats:3})).status,409); await Booking.deleteMany({rideId}); });
    await test('full and restricted rides excluded from public reads',async()=>{ await Ride.updateOne({_id:rideId},{$set:{bookedSeats:2}}); assert.equal((await request(passenger,`/${rideId}`)).status,404); await Ride.updateOne({_id:rideId},{$set:{bookedSeats:0,rideVisibility:'campus_only'}}); assert.equal((await request(passenger,`/${rideId}`)).status,404); await Ride.updateOne({_id:rideId},{$set:{rideVisibility:'public'}}); });
    await test('cancel retains history and excludes all public reads',async()=>{ assert.equal((await request(a,`/${rideId}/cancel`,'PATCH')).status,200); const doc=await Ride.findById(rideId); assert.equal(doc?.rideStatus,RideStatus.CANCELLED); assert.equal(doc?.isDeleted,false); assert.equal((await request(a,'/my')).body.data.rides.length,1); assert.equal((await request(passenger,`/${rideId}`)).status,404); assert.equal((await request(a,`/${rideId}`,'PATCH',{availableSeats:1})).status,400); assert.equal((await request(a,`/${rideId}/start`,'PATCH')).status,400); });
    await test('invalid IDs and query input return controlled errors',async()=>{ assert.equal((await request(a,'/my/not-an-id')).status,400); assert.equal((await request(passenger,'?limit=NaN')).status,400); });
    await test('vehicle profile mismatch and foreign edit denied',async()=>{ await Vehicle.updateOne({_id:va._id},{$set:{driverProfileId:pb._id}}); assert.equal((await request(a,'','POST',payload)).status,400); await Vehicle.updateOne({_id:va._id},{$set:{driverProfileId:pa._id}}); const created=await request(a,'','POST',payload); assert.equal((await request(a,'/'+created.body.data.ride._id,'PATCH',{vehicleId:vb._id})).status,400); });
    await test('terminal ride cannot be cancelled or resurrected',async()=>{ const created=await request(a,'','POST',payload); const id=created.body.data.ride._id; await Ride.updateOne({_id:id},{$set:{rideStatus:RideStatus.COMPLETED}}); assert.equal((await request(a,'/'+id+'/cancel','PATCH')).status,400); assert.equal((await request(a,'/'+id,'PATCH',{departureTime:payload.departureTime})).status,400); });
    await test('revoked profile excluded from search and nearby',async()=>{ await DriverProfile.updateOne({_id:pa._id},{$set:{verificationStatus:VS.REJECTED}}); const found=await RideService.searchRides({source:'Security test'}); assert(!found.rides.some(r=>(r.driverId as any)._id.toString()===a._id.toString())); const nearby=await RideService.findNearbyRides(72.5,23.0); assert(!nearby.some(r=>(r.driverId as any)._id.toString()===a._id.toString())); await DriverProfile.updateOne({_id:pa._id},{$set:{verificationStatus:VS.VERIFIED}}); });
    await test('regex search text is literal',async()=>{ const found=await RideService.searchRides({source:'.*'}); assert(!found.rides.some(r=>(r.driverId as any)._id.toString()===a._id.toString())); });
    await test('concurrent edits cannot overwrite lifecycle transitions',async()=>{ const created=await request(a,'','POST',payload); const id=created.body.data.ride._id; const results=await Promise.all([request(a,'/'+id,'PATCH',{availableSeats:2}),request(a,'/'+id+'/cancel','PATCH')]); assert(results.every(r=>[200,400,409].includes(r.status))); const final=await Ride.findById(id); if(results[1].status===200) assert.equal(final?.rideStatus,RideStatus.CANCELLED); });
    await test('service authorization cannot bypass middleware',async()=>{ await assert.rejects(()=>RideService.createRide(passenger._id.toString(),payload), (e:any)=>e.statusCode===403); });
    console.log(`Phase 3A HTTP security: ${passed} PASS, 0 FAIL`);
  } finally {
    await Booking.deleteMany({driverId:{$in:ids}}); await Ride.deleteMany({driverId:{$in:ids}}); await Vehicle.deleteMany({userId:{$in:ids}}); await DriverProfile.deleteMany({userId:{$in:ids}}); await User.deleteMany({_id:{$in:ids}});
    await new Promise<void>(resolve=>server.close(()=>resolve())); await mongoose.disconnect();
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
