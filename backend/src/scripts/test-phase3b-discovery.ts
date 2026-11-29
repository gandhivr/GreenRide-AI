import assert from 'node:assert/strict';
import express from 'express';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { User, UserRole, AccountStatus } from '../models/user.model.js';
import { DriverProfile, VerificationLifecycleStatus as VS } from '../models/driverProfile.model.js';
import { Vehicle } from '../models/vehicle.model.js';
import { Ride, RideStatus } from '../models/ride.model.js';
import { RideService } from '../services/ride.service.js';
import rideRoutes from '../routes/ride.routes.js';
import { generateAccessToken } from '../utils/jwt.util.js';
import { assertIsolatedTestDb } from './_testDbGuard.js';

// Never run this script against the dev database (see _testDbGuard.ts).
assertIsolatedTestDb();

async function run() {
 await mongoose.connect(env.MONGO_URI);
 await Ride.init();
 const app=express();app.use(express.json());app.use('/api/rides',rideRoutes);
 const server=app.listen(0,'127.0.0.1'); await new Promise<void>(resolve=>server.once('listening',resolve));
 const base=`http://127.0.0.1:${(server.address() as {port:number}).port}/api/rides`;
 const ids: mongoose.Types.ObjectId[]=[];let passed=0;
 const test=async(name:string,fn:()=>Promise<void>)=>{await fn();console.log(`PASS ${++passed}: ${name}`);};
 async function makeUser(role:UserRole) { const u=await User.create({fullName:'Discovery test',email:`discovery-${new mongoose.Types.ObjectId()}@example.edu`,password:'Test-password-123',role,isVerified:true,accountStatus:AccountStatus.ACTIVE});ids.push(u._id);return u; }
 async function request(u:any,path:string){const response=await fetch(base+path,{headers:u?{Authorization:`Bearer ${generateAccessToken({userId:u._id.toString(),role:u.role})}`}:{}});return {status:response.status,body:await response.json() as any};}
 try {
  const driver=await makeUser(UserRole.DRIVER), passenger=await makeUser(UserRole.STUDENT);
  const dp=await DriverProfile.create({userId:driver._id,drivingLicenseNumber:`TEST${driver._id}`,licenseExpiry:new Date(Date.now()+365*86400000),verificationStatus:VS.VERIFIED});
  const vehicle=await Vehicle.create({userId:driver._id,driverProfileId:dp._id,registrationNumber:`TEST${driver._id}`,company:'Test',model:'Car',vehicleType:'four_wheeler',fuelType:'petrol',seatCapacity:4,verificationStatus:'approved',rcVerificationStatus:'approved',rcDocumentFront:'PRIVATE'});
  const date=new Date(Date.now()+2*86400000).toISOString().slice(0,10), preferred=new Date(date+'T08:30:00+05:30');
  const payload={vehicleId:vehicle._id.toString(),source:{address:'Different pickup label',location:{type:'Point' as const,coordinates:[80,20] as [number,number]}},destination:{address:'Different destination label',location:{type:'Point' as const,coordinates:[80.1,20.1] as [number,number]}},departureTime:preferred.toISOString(),availableSeats:3,allowLuggage:true};
  const ride=await RideService.createRide(driver._id.toString(),payload);
  const q={source:'Passenger label',destination:'Other label',sourceLng:'80',sourceLat:'20',destinationLng:'80.1',destinationLat:'20.1',departureDate:date,preferredTime:preferred.toISOString(),availableSeats:'2'};
  const search=(changes:Record<string,string>={})=>request(passenger,'?'+new URLSearchParams({...q,...changes}));
  await test('active passenger gets an excellent geospatial match despite different labels',async()=>{const r=await search();assert.equal(r.status,200,JSON.stringify(r.body));assert.equal(r.body.data.rides[0]._id,ride._id.toString());assert.equal(r.body.data.rides[0].matchScore,100);assert.equal(r.body.data.rides[0].matchLabel,'Excellent Match');assert(r.body.data.rides[0].pickupDistance<=1);});
  await test('unauthenticated list/detail denied',async()=>{assert.equal((await request(null,'')).status,401);assert.equal((await request(null,'/'+ride._id)).status,401);});
  await test('unverified passenger blocked',async()=>{await User.updateOne({_id:passenger._id},{$set:{isVerified:false}});assert.equal((await search()).status,403);await User.updateOne({_id:passenger._id},{$set:{isVerified:true}});});
  for(const status of [AccountStatus.SUSPENDED,AccountStatus.BLOCKED,AccountStatus.DEACTIVATED]) await test(`${status} passenger blocked`,async()=>{await User.updateOne({_id:passenger._id},{$set:{accountStatus:status}});assert.equal((await search()).status,403);assert.equal((await request(passenger,'/'+ride._id)).status,403);});
  await User.updateOne({_id:passenger._id},{$set:{accountStatus:AccountStatus.ACTIVE}});
  await test('active drivers can search as passengers during review',async()=>{const p=await DriverProfile.create({userId:passenger._id,drivingLicenseNumber:`TEST${passenger._id}`,licenseExpiry:new Date(Date.now()+365*86400000),verificationStatus:VS.MANUAL_REVIEW});await User.updateOne({_id:passenger._id},{$set:{role:UserRole.DRIVER}});for(const state of [VS.MANUAL_REVIEW,VS.UNDER_REVIEW,VS.VERIFIED]){await DriverProfile.updateOne({_id:p._id},{$set:{verificationStatus:state}});assert.equal((await search()).status,200);}});
  for(const status of [RideStatus.CANCELLED,RideStatus.COMPLETED,RideStatus.EXPIRED,RideStatus.ACTIVE,RideStatus.ONGOING]) await test(`${status} excluded regardless of score`,async()=>{await Ride.updateOne({_id:ride._id},{$set:{rideStatus:status}});assert.equal((await search()).body.data.total,0);assert.equal((await request(passenger,'/'+ride._id)).status,404);});
  await Ride.updateOne({_id:ride._id},{$set:{rideStatus:RideStatus.UPCOMING}});
  await test('past departure excluded',async()=>{await Ride.updateOne({_id:ride._id},{$set:{departureTime:new Date(Date.now()-1000)}});assert.equal((await search()).body.data.total,0);await Ride.updateOne({_id:ride._id},{$set:{departureTime:preferred}});});
  await test('remaining seats respected without inventory changes',async()=>{await Ride.updateOne({_id:ride._id},{$set:{bookedSeats:2}});assert.equal((await search()).body.data.total,0);assert.equal((await search({availableSeats:'1'})).body.data.total,1);assert.equal((await Ride.findById(ride._id))?.bookedSeats,2);await Ride.updateOne({_id:ride._id},{$set:{bookedSeats:0}});});
  await test('pickup radius hard exclusion',async()=>{assert.equal((await search({sourceLng:'80.05',pickupRadius:'1000'})).body.data.total,0);});
  await test('distance calculation accurate',async()=>{const r=await search({sourceLat:'20.001'});assert(r.body.data.rides[0].pickupDistance>=110 && r.body.data.rides[0].pickupDistance<=113);});
  await test('destination radius hard exclusion',async()=>{assert.equal((await search({destinationLat:'20.2'})).body.data.total,0);});
  await test('preferred time scores decrease, then exclude',async()=>{const close=await search({preferredTime:new Date(preferred.getTime()+5*60000).toISOString()});const later=await search({preferredTime:new Date(preferred.getTime()+30*60000).toISOString()});assert(close.body.data.rides[0].matchScore>later.body.data.rides[0].matchScore);assert.equal((await search({preferredTime:new Date(preferred.getTime()+120*60000).toISOString()})).body.data.total,0);});
  for(const status of [AccountStatus.BLOCKED,AccountStatus.SUSPENDED]) await test(`${status} driver hard exclusion`,async()=>{await User.updateOne({_id:driver._id},{$set:{accountStatus:status}});assert.equal((await search()).body.data.total,0);await User.updateOne({_id:driver._id},{$set:{accountStatus:AccountStatus.ACTIVE}});});
  await test('unverified profile and unapproved vehicle excluded',async()=>{await DriverProfile.updateOne({_id:dp._id},{$set:{verificationStatus:VS.MANUAL_REVIEW}});assert.equal((await search()).body.data.total,0);await DriverProfile.updateOne({_id:dp._id},{$set:{verificationStatus:VS.VERIFIED}});await Vehicle.updateOne({_id:vehicle._id},{$set:{rcVerificationStatus:'pending'}});assert.equal((await search()).body.data.total,0);await Vehicle.updateOne({_id:vehicle._id},{$set:{rcVerificationStatus:'approved'}});});
  await test('restricted visibility and women-only flag fail closed',async()=>{for(const visibility of ['campus_only','community_only','women_only']){await Ride.updateOne({_id:ride._id},{$set:{rideVisibility:visibility}});assert.equal((await search()).body.data.total,0);}await Ride.updateOne({_id:ride._id},{$set:{rideVisibility:'public',allowWomenOnly:true}});assert.equal((await search()).body.data.total,0);await Ride.updateOne({_id:ride._id},{$set:{allowWomenOnly:false}});});
  await test('safe search/detail representation',async()=>{for(const response of [await search(),await request(passenger,'/'+ride._id)]){const text=JSON.stringify(response.body);for(const key of ['email','phone','drivingLicenseNumber','registrationNumber','studentMasterRecordId','ocrData','verificationChecks','rcDocumentFront','driverProfileId','__v'])assert(!text.includes('"'+key+'"'),key);}});
  await test('reverse direction excluded even within generous radii',async()=>{const reversed={...payload,source:payload.destination,destination:payload.source};const rev=await RideService.createRide(driver._id.toString(),reversed);const r=await search({pickupRadius:'10000',destinationRadius:'10000',sourceLng:'80.045',sourceLat:'20.045',destinationLng:'80.055',destinationLat:'20.055'});assert(!r.body.data.rides.some((x:any)=>x._id===rev._id.toString()));await Ride.deleteOne({_id:rev._id});});
  await test('ranking before pagination, stable total and pages',async()=>{await RideService.createRide(driver._id.toString(),{...payload,departureTime:new Date(preferred.getTime()+20*60000).toISOString()});const first=await search({limit:'1'}),second=await search({limit:'1',page:'2'});assert.equal(first.body.data.total,2);assert.equal(first.body.data.pages,2);assert.equal(first.body.data.rides[0]._id,ride._id.toString());assert.notEqual(second.body.data.rides[0]._id,ride._id.toString());assert(first.body.data.rides[0].matchScore>second.body.data.rides[0].matchScore);});
  await test('invalid inputs rejected',async()=>{const invalid: Record<string,string>[] = [{sourceLng:'181'},{sourceLat:''},{departureDate:'2026-02-30'},{limit:'101'},{page:'0'},{timeTolerance:'999'},{preferredTime:new Date(preferred.getTime()+86400000).toISOString()}];for(const changes of invalid)assert.equal((await search(changes)).status,400);});
  await test('legacy filters cannot override restricted audience policy',async()=>{await Ride.updateOne({_id:ride._id},{$set:{allowWomenOnly:true}});const r=await request(passenger,'?allowWomenOnly=true');assert.equal(r.status,200);assert.equal(r.body.data.total,0);await Ride.updateOne({_id:ride._id},{$set:{allowWomenOnly:false}});});
  await test('date-only matching uses campus date boundaries',async()=>{const r=await search({preferredTime:''});assert.equal(r.status,400);const {preferredTime:_,...dateQuery}=q;const found=await request(passenger,'?'+new URLSearchParams(dateQuery));assert.equal(found.status,200);assert(found.body.data.total>=1);});
  await test('preferences affect score without reserving seats',async()=>{const yes=await search({allowLuggage:'true'}),no=await search({allowLuggage:'false'});assert.equal(yes.body.data.rides[0].matchScore-no.body.data.rides[0].matchScore,10);});
  await test('geospatial query plan uses existing source index',async()=>{const plan=await Ride.aggregate([{$geoNear:{near:{type:'Point',coordinates:[80,20]},key:'source.location',distanceField:'distance',maxDistance:2000,spherical:true,query:{isDeleted:false}}}]).explain('executionStats');const text=JSON.stringify(plan);assert(text.includes('source.location_2dsphere'));console.log('Index verified: source.location_2dsphere');});
  console.log(`Phase 3B: ${passed} PASS, 0 FAIL`);
 } finally {await Ride.deleteMany({driverId:{$in:ids}});await Vehicle.deleteMany({userId:{$in:ids}});await DriverProfile.deleteMany({userId:{$in:ids}});await User.deleteMany({_id:{$in:ids}});await new Promise<void>(resolve=>server.close(()=>resolve()));await mongoose.disconnect();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});
