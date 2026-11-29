import http from 'http';
import mongoose from 'mongoose';
import app from '../app.js';
import { connectDB } from '../config/db.js';
import { User, UserRole, AccountStatus } from '../models/user.model.js';
import { Notification } from '../models/notification.model.js';
import { generateAccessToken } from '../utils/jwt.util.js';
import { logger } from '../config/logger.js';
import { assertIsolatedTestDb } from './_testDbGuard.js';

// Never run this script against the dev database (see _testDbGuard.ts).
assertIsolatedTestDb();

async function runNotificationCenterTest() {
  logger.info('============================================================');
  logger.info('STARTING GREENRIDE NOTIFICATION CENTER AUDIT & TEST SUITE');
  logger.info('============================================================');

  let passed = 0;
  let failed = 0;
  let server!: http.Server;
  let serverPort = 0;

  try {
    await connectDB();

    server = http.createServer(app);
    await new Promise<void>((r) => {
      server.listen(0, () => {
        const addr = server.address();
        serverPort = typeof addr === 'object' && addr ? addr.port : 5000;
        logger.info(`Test server running on port ${serverPort}`);
        r();
      });
    });

    const timestamp = Date.now();
    const serverUrl = `http://127.0.0.1:${serverPort}`;

    // Create User A & User B
    const userA = await User.create({
      fullName: 'Notification User A',
      email: `notif_a_${timestamp}@ljuniversity.edu.in`,
      password: 'Password123!',
      phone: '9555555551',
      role: UserRole.STUDENT,
      isVerified: true,
      accountStatus: AccountStatus.ACTIVE,
    });

    const userB = await User.create({
      fullName: 'Notification User B',
      email: `notif_b_${timestamp}@ljuniversity.edu.in`,
      password: 'Password123!',
      phone: '9555555552',
      role: UserRole.STUDENT,
      isVerified: true,
      accountStatus: AccountStatus.ACTIVE,
    });

    const tokenA = generateAccessToken({ userId: userA._id.toString(), role: userA.role });
    const tokenB = generateAccessToken({ userId: userB._id.toString(), role: userB.role });

    // Seed 3 unread notifications for User A, 1 for User B
    const notifA1 = await Notification.create({
      userId: userA._id,
      title: 'Booking Confirmed 🎉',
      message: 'Your ride from Hostels to LJ Campus is confirmed.',
      type: 'BOOKING_UPDATE',
      isRead: false,
    });

    const notifA2 = await Notification.create({
      userId: userA._id,
      title: 'Boarding OTP Code 🚗',
      message: 'Your boarding code is 482910.',
      type: 'BOARDING_OTP',
      isRead: false,
    });

    const notifA3 = await Notification.create({
      userId: userA._id,
      title: 'Green Points Awarded 🌱',
      message: 'You earned +45 Green Points for your eco trip.',
      type: 'GREEN_POINTS',
      isRead: false,
    });

    const notifB1 = await Notification.create({
      userId: userB._id,
      title: 'Private Notification B',
      message: 'Exclusive notification for User B.',
      type: 'SYSTEM',
      isRead: false,
    });

    // 1. GET /api/notifications for User A (Owner Read)
    const resGetA = await fetch(`${serverUrl}/api/notifications`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    const jsonGetA: any = await resGetA.json();

    if (resGetA.status === 200 && jsonGetA.data.notifications.length === 3 && jsonGetA.data.pagination.unreadCount === 3) {
      logger.info('  ✅ PASS [1]: GET /api/notifications returns 3 unread notifications & unreadCount = 3 for owner');
      passed++;
    } else {
      logger.error(`  ❌ FAIL [1]: Owner notifications query failed (${resGetA.status})`);
      failed++;
    }

    // 2. PATCH /api/notifications/:id/read (Mark-One)
    const resMarkOne = await fetch(`${serverUrl}/api/notifications/${notifA1._id}/read`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    const jsonMarkOne: any = await resMarkOne.json();

    if (resMarkOne.status === 200 && jsonMarkOne.data.notification.isRead === true) {
      logger.info('  ✅ PASS [2]: PATCH /api/notifications/:id/read successfully marked notification as read');
      passed++;
    } else {
      logger.error('  ❌ FAIL [2]: Mark notification as read failed');
      failed++;
    }

    // 3. IDOR Guard: User B attempting to mark User A's notification as read
    const resIdor = await fetch(`${serverUrl}/api/notifications/${notifA2._id}/read`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${tokenB}` },
    });

    if ([403, 404].includes(resIdor.status)) {
      logger.info(`  ✅ PASS [3]: IDOR Guard blocked foreign notification update (HTTP ${resIdor.status})`);
      passed++;
    } else {
      logger.error(`  ❌ FAIL [3]: IDOR update succeeded unexpectedly! Status: ${resIdor.status}`);
      failed++;
    }

    // 4. PATCH /api/notifications/read-all (Mark-All)
    const resMarkAll = await fetch(`${serverUrl}/api/notifications/read-all`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    const jsonMarkAll: any = await resMarkAll.json();

    if (resMarkAll.status === 200 && (jsonMarkAll.success === true || jsonMarkAll.data?.modifiedCount !== undefined)) {
      logger.info('  ✅ PASS [4]: PATCH /api/notifications/read-all marked all remaining notifications as read');
      passed++;
    } else {
      logger.error('  ❌ FAIL [4]: Mark-all notifications failed');
      failed++;
    }

    // 5. Verify Unread Count after mark-all is 0
    const resGetA2 = await fetch(`${serverUrl}/api/notifications`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    const jsonGetA2: any = await resGetA2.json();

    if (jsonGetA2.data.pagination.unreadCount === 0) {
      logger.info('  ✅ PASS [5]: Unread count reduced to 0 after mark-all');
      passed++;
    } else {
      logger.error(`  ❌ FAIL [5]: Unread count is ${jsonGetA2.data.pagination.unreadCount}, expected 0`);
      failed++;
    }

    // Clean up
    await Promise.all([
      User.deleteMany({ _id: { $in: [userA._id, userB._id] } }),
      Notification.deleteMany({ _id: { $in: [notifA1._id, notifA2._id, notifA3._id, notifB1._id] } }),
    ]);

    server.close();
    await mongoose.disconnect();

    logger.info('============================================================');
    logger.info(`NOTIFICATION CENTER SUITE COMPLETE: ${passed} PASSED, ${failed} FAILED`);
    logger.info('============================================================');

    process.exit(failed === 0 ? 0 : 1);
  } catch (err: any) {
    logger.error(`❌ Unexpected error during Notification test: ${err.message}`);
    if (server!) server.close();
    process.exit(1);
  }
}

runNotificationCenterTest();
