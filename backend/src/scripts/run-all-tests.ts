import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
const suites = [
  { name: "Phase 1 Core Reliability & Security", file: "src/scripts/test-phase1-reliability-security.ts" },
  { name: "Phase 2 Complete Ride Journey", file: "src/scripts/test-phase2-complete-ride-journey.ts" },
  { name: "Recovery API manifests and admin data", file: "src/scripts/test-recovery-api.ts" },
  {
    "name": "Onboarding (Smart Suite)",
    "file": "src/scripts/test-smart-onboarding-suite.ts"
  },
  {
    "name": "Onboarding Security",
    "file": "src/scripts/test-onboarding-security.ts"
  },
  {
    "name": "Account / Driver Role Separation",
    "file": "src/scripts/test-account-driver-separation.ts"
  },
  {
    "name": "Phase 2 Database Architecture",
    "file": "src/scripts/test-phase2-database.ts"
  },
  {
    "name": "Phase 2B Driver Verification",
    "file": "src/scripts/test-phase2b-driver-verification.ts"
  },
  {
    "name": "Phase 2B Student Identity Binding",
    "file": "src/scripts/test-phase2b-student-identity-binding.ts"
  },
  {
    "name": "Phase 2B Zero-False-Positive OCR",
    "file": "src/scripts/test-phase2b-zero-false-positive.ts"
  },
  {
    "name": "Phase 3A Ride Offer Lifecycle",
    "file": "src/scripts/test-phase3a-rides.ts"
  },
  {
    "name": "Phase 3A Ride Security",
    "file": "src/scripts/test-phase3a-security.ts"
  },
  {
    "name": "Phase 3B Geospatial Discovery",
    "file": "src/scripts/test-phase3b-discovery.ts"
  },
  {
    "name": "Phase 3C Booking & Allocation Engine",
    "file": "src/scripts/test-phase3c-bookings.ts"
  },
  {
    "name": "Phase 3D Ride Execution & OTP Verification",
    "file": "src/scripts/test-phase3d-execution.ts"
  },
  {
    "name": "Phase 3D Transaction Rollback & Failure",
    "file": "src/scripts/test-phase3d-notification-rollback.ts"
  },
  {
    "name": "Phase 3D Final Release Audit",
    "file": "src/scripts/test-phase3d-final-verification.ts"
  },
  {
    "name": "P0 Bug Fixes & Regression Guard",
    "file": "src/scripts/test-p0-fixes.ts"
  },
  {
    "name": "Corridor Route Matching & Direction Safety",
    "file": "src/scripts/test-corridor-matching.ts"
  },
  {
    "name": "Phase 6A Emergency SOS Security",
    "file": "src/scripts/test-phase6a-sos.ts"
  },
  {
    "name": "Phase 6B Live GPS Telemetry & Map Tracking",
    "file": "src/scripts/test-phase6b-tracking.ts"
  },
  {
    "name": "Phase 6C In-Ride Socket.io Chat",
    "file": "src/scripts/test-phase6c-chat.ts"
  },
  {
    "name": "Notifications Center & Action Hooks",
    "file": "src/scripts/test-notification-center.ts"
  },
  {
    "name": "Phase 3 Daily Commute Features",
    "file": "src/scripts/test-phase3-commute.ts"
  },
  {
    "name": "Phase 4 Matching & Location Quality",
    "file": "src/scripts/test-phase4-matching.ts"
  },
  {
    "name": "Phase 5 Safety & Campus Operations Admin",
    "file": "src/scripts/test-phase5-safety-admin.ts"
  },
  {
    "name": "Phase 6 Notifications & Product UX",
    "file": "src/scripts/test-phase6-notifications-ux.ts"
  },
  {
    "name": "Phase 8 Leaderboard & Gamification",
    "file": "src/scripts/test-phase8-leaderboard.ts"
  },
  {
    "name": "Phase 9 Admin Analytics & ESG Metrics",
    "file": "src/scripts/test-phase9-analytics.ts"
  },
  {
    "name": "Geoapify & Routing Integration",
    "file": "src/scripts/test-geo-service.ts"
  },
  {
    "name": "Ahmedabad Location Search & Corridor Matching",
    "file": "src/scripts/test-ahmedabad-location-search.ts"
  }
];
await mkdir('logs/recovery', {recursive:true});
const results=[];
for(const suite of suites){
 console.log('RUN '+suite.name);
 const child=spawn(process.execPath,['src/scripts/with-test-replica.mjs',suite.file],{windowsHide:true,env:{...process.env,SMTP_USER:'',SMTP_PASS:''}});
 let output='';child.stdout.on('data',d=>output+=d);child.stderr.on('data',d=>output+=d);
 const code=await new Promise<number|null>((resolve,reject)=>{child.on('error',reject);child.on('exit',resolve)});
 const clean=output.replace(/\u001b\[[0-9;]*m/g,'').replace(/(OTP Code: )\d+/g,'$1[redacted]').replace(/(Bearer )[^\s"']+/g,'$1[redacted]');
 const filename=suite.file.split('/').pop()!.replace('.ts','.log');
 await writeFile('logs/recovery/'+filename,clean);
 // Suite exit codes are authoritative; never invent assertion counts from checkmark emojis.
 const result={name:suite.name,file:suite.file,exitCode:code,status:code===0?'PASS':'FAIL',log:'logs/recovery/'+filename};results.push(result);
 console.log(result.status+' '+suite.name);
 await writeFile('logs/recovery/results.json',JSON.stringify(results,null,2));
}
const failed=results.filter(r=>r.status==='FAIL').length;
console.log(results.length+' suites: '+(results.length-failed)+' PASS, '+failed+' FAIL');
process.exitCode=failed?1:0;
