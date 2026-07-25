import dotenv from 'dotenv';
import { EmailService } from './src/services/email.service.js';

dotenv.config();

async function testEmail() {
  console.log('Testing Email Service...');
  const testEmail = 'greenrideai@gmail.com';
  console.log(`Sending test approval email to: ${testEmail}`);

  const success = await EmailService.sendApprovalEmail(
    testEmail,
    'Harshit Jain',
    'LJ University'
  );

  console.log(`Email Send Result: ${success ? 'SUCCESS ✅' : 'FAILED ❌'}`);
  process.exit(0);
}

testEmail();
