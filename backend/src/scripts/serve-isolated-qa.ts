import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { User, UserRole, AccountStatus } from '../models/user.model.js';
import { DriverProfile, VerificationLifecycleStatus } from '../models/driverProfile.model.js';
import { Vehicle } from '../models/vehicle.model.js';
if (!env.MONGO_URI.includes('/phase3c_test')) throw Error('QA server requires the disposable replica runner');
process.env.SMTP_USER=''; process.env.SMTP_PASS='';
await mongoose.connect(env.MONGO_URI);
for (const [key,role] of [['passenger-a','Student'],['passenger-b','Student'],['driver-a','Driver'],['driver-b','Driver'],['admin-a','Admin'],['unverified-driver','Driver'],['unrelated-user','Student']] as const) {
 const u=await User.create({fullName:`QA ${key}`,email:`${key}@qa.example.edu`,password:'QA-local-2026!',role,isVerified:true,accountStatus:AccountStatus.ACTIVE,onboardingCompleted:true});
 if(role==='Driver') {
 const p=await DriverProfile.create({userId:u._id,drivingLicenseNumber:`QA${u._id}`,licenseExpiry:new Date(Date.now()+365*86400000),verificationStatus:key==='unverified-driver'?VerificationLifecycleStatus.MANUAL_REVIEW:VerificationLifecycleStatus.VERIFIED});
 await Vehicle.create({userId:u._id,driverProfileId:p._id,registrationNumber:`QA${u._id}`,company:'QA',model:'Campus Car',vehicleType:'four_wheeler',fuelType:'petrol',seatCapacity:4,verificationStatus:'approved',rcVerificationStatus:'approved'});
 }
}
await mongoose.disconnect();
await import('../server.js');
console.log('Isolated QA server started with seven synthetic accounts.');
