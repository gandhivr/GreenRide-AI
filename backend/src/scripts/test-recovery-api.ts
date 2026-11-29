import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import app from '../app.js';
import {env} from '../config/env.js';
import {User,UserRole,AdminRole} from '../models/user.model.js';
import {DriverProfile,VerificationLifecycleStatus} from '../models/driverProfile.model.js';
import {Vehicle} from '../models/vehicle.model.js';
import {Ride} from '../models/ride.model.js';
import {RideService} from '../services/ride.service.js';
import {RideBookingService} from '../services/rideBooking.service.js';
import {generateAccessToken} from '../utils/jwt.util.js';
import { assertIsolatedTestDb } from './_testDbGuard.js';

// Never run this script against the dev database (see _testDbGuard.ts).
assertIsolatedTestDb();
if(!env.MONGO_URI.includes('/phase3c_test'))throw Error('Use the isolated replica runner');
await mongoose.connect(env.MONGO_URI);await Ride.init();
const server=app.listen(0,'127.0.0.1');await new Promise<void>(r=>server.once('listening',r));
const base=`http://127.0.0.1:${(server.address() as {port:number}).port}/api`;
let checks=0;const check=(v:unknown,msg:string)=>{assert(v,msg);console.log(`PASS ${++checks}: ${msg}`)};
async function user(role:UserRole){return User.create({fullName:'Recovery QA '+role,email:`${new mongoose.Types.ObjectId()}@qa.example.edu`,password:'QA-local-2026!',role,...(role===UserRole.ADMIN?{adminRole:AdminRole.SYSTEM_ADMIN}:{}),isVerified:true,accountStatus:'active'})}
async function get(actor:any,path:string){const r=await fetch(base+path,{headers:actor?{Authorization:`Bearer ${generateAccessToken({userId:actor._id.toString(),role:actor.role})}`}:{}});return {status:r.status,body:await r.json() as any}}
try{
 const driver=await user(UserRole.DRIVER),other=await user(UserRole.DRIVER),passenger=await user(UserRole.STUDENT),admin=await user(UserRole.ADMIN);
 for(const u of [driver,other])await DriverProfile.create({userId:u._id,drivingLicenseNumber:'QA'+u._id,licenseExpiry:new Date(Date.now()+365*86400000),verificationStatus:VerificationLifecycleStatus.VERIFIED});
 const profile=await DriverProfile.findOne({userId:driver._id});
 const vehicle=await Vehicle.create({userId:driver._id,driverProfileId:profile!._id,registrationNumber:'QA'+driver._id,company:'QA',model:'Car',vehicleType:'four_wheeler',fuelType:'petrol',seatCapacity:4,verificationStatus:'approved',rcVerificationStatus:'approved'});
 const ride=await RideService.createRide(driver._id.toString(),{vehicleId:vehicle._id.toString(),source:{address:'QA source',location:{type:'Point',coordinates:[72.5,23]}},destination:{address:'QA destination',location:{type:'Point',coordinates:[72.55,23.1]}},departureTime:new Date(Date.now()+3600000).toISOString(),availableSeats:3,pricePerSeat:20});
 const request=await RideBookingService.submit(ride._id.toString(),passenger._id.toString(),{seatsRequested:2});await RideBookingService.decide(request!._id.toString(),driver._id.toString(),'accept');
 check((await get(null,`/rides/${ride._id}/bookings`)).status===401,'Manifest requires authentication');
 check((await get(other,`/rides/${ride._id}/bookings`)).status===404,'Foreign driver cannot read manifest');
 check((await get(passenger,`/rides/${ride._id}/bookings`)).status===403,'Passenger cannot read driver manifest');
 const manifest=await get(driver,`/rides/${ride._id}/bookings`);check(manifest.status===200&&manifest.body.data.bookings[0].seatsBooked===2,'Owner sees actual confirmed passenger seats');
 check(!/password|otpHash|phone|email|license/i.test(JSON.stringify(manifest.body.data)),'Manifest excludes private credentials and contact data');
 check((await get(passenger,'/admin/users')).status===403,'Non-admin cannot list users');
 check((await get(null,'/student-master')).status===401,'Student master records require authentication');
 check((await get(passenger,'/student-master')).status===403,'Student master records require admin role');
 check((await get(admin,'/student-master')).status===200,'Admin can read isolated master records');
 check((await get(admin,'/student-master?search=%5B')).status===200,'Master search treats regex characters literally');
 check((await get(admin,'/student-master?search%5B%24ne%5D=x')).status===400,'Master search rejects structured query input');
 check((await get(admin,'/student-master?limit=0')).status===400,'Master search rejects unbounded pagination');
 const deniedImport=await fetch(base+'/student-master/import',{method:'POST'});
 check(deniedImport.status===401,'Student master import authenticates before file upload');
 check((await get(null,'/admin/heatmap')).status===401,'Heatmap requires authentication');
 check((await get(other,'/admin/heatmap')).status===403,'Driver cannot read admin heatmap');
 const density=await get(admin,'/admin/heatmap');check(density.status===200&&density.body.data.points.some((p:any)=>p.lng===72.5&&p.lat===23&&p.count===1),'Heatmap contains real persisted pickup counts');
 const accounts=await get(admin,'/admin/users');check(accounts.status===200&&accounts.body.data.users.length===4,'Admin sees actual isolated accounts');check(!/password|otp|phone|email/i.test(JSON.stringify(accounts.body.data)),'Admin user list excludes credentials and contact fields');
 console.log(`Recovery API: ${checks} PASS, 0 FAIL`);
}finally{await new Promise<void>(r=>server.close(()=>r()));await mongoose.disconnect()}
