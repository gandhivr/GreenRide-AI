import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import mongoose from 'mongoose';
import app from '../app.js';
import { env } from '../config/env.js';
import { User, UserRole, AccountStatus } from '../models/user.model.js';
import {
  Notification,
  NotificationCategory,
  NotificationChannel,
  DeliveryStatus,
} from '../models/notification.model.js';
import { NotificationService } from '../services/notification.service.js';
import { generateAccessToken } from '../utils/jwt.util.js';
import { assertIsolatedTestDb } from './_testDbGuard.js';

// Never run this script against the dev database (see _testDbGuard.ts).
assertIsolatedTestDb();

let passed = 0;
let failed = 0;

function pass(name: string) {
  passed++;
  console.log(`PASS ${passed}: ${name}`);
}

function fail(name: string, error: any) {
  failed++;
  console.error(`FAIL: ${name}`);
  console.error(error);
  process.exitCode = 1;
}

async function run() {
  console.log('🚀 Starting Phase 6 Notifications & Product UX Test Suite...\n');

  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(env.MONGO_URI);
  }

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const port = (server.address() as any).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  const createdUserIds: mongoose.Types.ObjectId[] = [];

  async function makeUser(prefix = 'p6', role = UserRole.STUDENT) {
    const unique = new mongoose.Types.ObjectId().toString().slice(-6);
    const u = await User.create({
      fullName: `User ${prefix}_${unique}`,
      email: `${prefix}_${unique}@example.edu`,
      password: 'TestPassword123!',
      role,
      isVerified: true,
      accountStatus: AccountStatus.ACTIVE,
      tokenVersion: 0,
      notificationPreferences: {
        channels: { inApp: true, email: true, sms: false },
        categories: { rideUpdates: true, commuteAlerts: true, safetyAlerts: true, systemAnnouncements: true },
      },
      uiPreferences: {
        theme: 'system',
        highContrast: false,
        reducedMotion: false,
      },
    });
    createdUserIds.push(u._id);
    return u;
  }

  async function api(path: string, options: { method?: string; token?: string; body?: any } = {}): Promise<{ status: number; data: any }> {
    const { method = 'GET', token, body } = options;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
    const data: any = await res.json().catch(() => null);
    return { status: res.status, data };
  }

  try {
    const studentA = await makeUser('studentA');
    const studentB = await makeUser('studentB');
    const tokenA = generateAccessToken({ userId: studentA._id.toString(), role: studentA.role, tokenVersion: 0 });
    const tokenB = generateAccessToken({ userId: studentB._id.toString(), role: studentB.role, tokenVersion: 0 });

    // ----------------------------------------------------
    // 1. Publishing in-app notification & delivery verification
    // ----------------------------------------------------
    const notif1 = await NotificationService.publishNotification({
      userId: studentA._id.toString(),
      title: 'Ride Confirmed',
      message: 'Your ride from Campus North to City Center has been confirmed.',
      category: NotificationCategory.RIDE,
      actionUrl: '/rides/ride-12345',
      channels: [NotificationChannel.IN_APP],
    });

    assert.ok(notif1, 'Notification should be created');
    assert.equal(notif1.deliveryStatus, DeliveryStatus.DELIVERED);
    assert.equal(notif1.category, NotificationCategory.RIDE);
    assert.equal(notif1.isRead, false);
    pass('In-app notification created and marked DELIVERED');

    // ----------------------------------------------------
    // 2. Fetch notifications list & unread count
    // ----------------------------------------------------
    const listRes = await api('/api/notifications', { token: tokenA });
    assert.equal(listRes.status, 200);
    assert.equal(listRes.data.data.unreadCount, 1);
    assert.equal(listRes.data.data.notifications.length, 1);
    assert.equal(listRes.data.data.notifications[0].title, 'Ride Confirmed');
    pass('Notifications fetched with accurate unread count');

    // ----------------------------------------------------
    // 3. Category filtering
    // ----------------------------------------------------
    await NotificationService.publishNotification({
      userId: studentA._id.toString(),
      title: 'Safety Alert: Campus Incident',
      message: 'Security update regarding north gate operations.',
      category: NotificationCategory.SAFETY,
      channels: [NotificationChannel.IN_APP],
    });

    const filterRide = await api('/api/notifications?category=RIDE', { token: tokenA });
    assert.equal(filterRide.status, 200);
    assert.equal(filterRide.data.data.notifications.length, 1);
    assert.equal(filterRide.data.data.notifications[0].category, NotificationCategory.RIDE);

    const filterSafety = await api('/api/notifications?category=SAFETY', { token: tokenA });
    assert.equal(filterSafety.status, 200);
    assert.equal(filterSafety.data.data.notifications.length, 1);
    assert.equal(filterSafety.data.data.notifications[0].category, NotificationCategory.SAFETY);
    pass('Category filtering correctly scopes notification query');

    // ----------------------------------------------------
    // 4. Sensitive Data Redaction (Anti-Leak Rule)
    // ----------------------------------------------------
    const sensitiveNotif = await NotificationService.publishNotification({
      userId: studentA._id.toString(),
      title: 'Boarding Ready',
      message: 'Your driver is waiting. Your boarding OTP is 749281. Do not share password with strangers.',
      category: NotificationCategory.RIDE,
      channels: [NotificationChannel.IN_APP],
    });

    assert.ok(sensitiveNotif);
    assert.ok(!sensitiveNotif.message.includes('749281'), 'Raw OTP must not be stored in notification message');
    assert.ok(sensitiveNotif.message.includes('[REDACTED]'), 'OTP digits must be replaced with [REDACTED]');
    pass('Sensitive OTP and token digits are scrubbed from notification text');

    // ----------------------------------------------------
    // 5. Deduplication Engine
    // ----------------------------------------------------
    const dedupKey = `ride_req_${studentA._id}_sample`;
    const notifDedup1 = await NotificationService.publishNotification({
      userId: studentA._id.toString(),
      title: 'Ride Match Found',
      message: 'Found a matching carpool.',
      category: NotificationCategory.RIDE,
      dedupKey,
      channels: [NotificationChannel.IN_APP],
    });
    assert.ok(notifDedup1, 'First notification with dedupKey should be created');

    const notifDedup2 = await NotificationService.publishNotification({
      userId: studentA._id.toString(),
      title: 'Ride Match Found',
      message: 'Found a matching carpool duplicate.',
      category: NotificationCategory.RIDE,
      dedupKey,
      channels: [NotificationChannel.IN_APP],
    });
    assert.equal(notifDedup2, null, 'Duplicate notification within deduplication window must be suppressed');
    pass('Duplicate events within deduplication window are safely suppressed');

    // ----------------------------------------------------
    // 6. User Channel Preference Enforcement
    // ----------------------------------------------------
    // Disable email notifications for Student A
    studentA.notificationPreferences = {
      channels: { inApp: true, email: false, sms: false },
      categories: { rideUpdates: false, commuteAlerts: true, safetyAlerts: true, systemAnnouncements: true },
    };
    await studentA.save();

    // Ride notification should now be suppressed because rideUpdates category is disabled
    const suppressedCategoryNotif = await NotificationService.publishNotification({
      userId: studentA._id.toString(),
      title: 'Ride Cancelled',
      message: 'Your ride was cancelled.',
      category: NotificationCategory.RIDE,
      channels: [NotificationChannel.IN_APP],
    });
    assert.equal(suppressedCategoryNotif, null, 'Notification of disabled category should be suppressed');

    // Safety notification MUST NEVER be suppressed even when other categories or channels are disabled
    const nonSuppressibleSafetyNotif = await NotificationService.publishNotification({
      userId: studentA._id.toString(),
      title: 'Campus Emergency Broadcast',
      message: 'Immediate safety alert for campus community.',
      category: NotificationCategory.SAFETY,
      channels: [NotificationChannel.IN_APP],
    });
    assert.ok(nonSuppressibleSafetyNotif, 'Safety notifications can never be disabled by preferences');
    assert.equal(nonSuppressibleSafetyNotif.category, NotificationCategory.SAFETY);
    pass('Preferences enforce suppression while ensuring safety alerts are non-suppressible');

    // ----------------------------------------------------
    // 7. Outbox Pipeline & Exponential Backoff / Terminal Failure
    // ----------------------------------------------------
    const outboxItem = await Notification.create({
      userId: studentA._id,
      title: 'Commute Summary Email',
      message: 'Weekly campus commute carbon stats.',
      category: NotificationCategory.COMMUTE,
      channel: NotificationChannel.EMAIL,
      deliveryStatus: DeliveryStatus.PENDING,
      retryCount: 0,
      maxRetries: 3,
      nextRetryAt: new Date(Date.now() - 5000), // Ready to retry now
    });

    // Run outbox retry processor
    const retryResult = await NotificationService.processOutboxRetries();
    assert.ok(retryResult.processed >= 1);

    const reloadedOutbox = await Notification.findById(outboxItem._id);
    assert.ok(reloadedOutbox);
    // In test mode without external mail transport, delivery transitions to FAILED or SENT
    if (reloadedOutbox.deliveryStatus === DeliveryStatus.FAILED) {
      assert.equal(reloadedOutbox.retryCount, 1);
      assert.ok(reloadedOutbox.nextRetryAt && reloadedOutbox.nextRetryAt.getTime() > Date.now());
      pass('Outbox retries record failure and schedule exponential backoff');

      // Fast-forward retryCount to maxRetries to verify terminal failure transition
      reloadedOutbox.retryCount = 3;
      reloadedOutbox.nextRetryAt = new Date(Date.now() - 5000);
      await reloadedOutbox.save();

      await NotificationService.processOutboxRetries();
      const terminalOutbox = await Notification.findById(outboxItem._id);
      assert.equal(terminalOutbox?.deliveryStatus, DeliveryStatus.TERMINAL_FAILURE);
      pass('Outbox transitions to TERMINAL_FAILURE once maxRetries is reached');
    } else {
      assert.equal(reloadedOutbox.deliveryStatus, DeliveryStatus.SENT);
      pass('Outbox notification successfully dispatched');
    }

    // ----------------------------------------------------
    // 8. Actionable Notifications: Read, Read-All, Delete, Isolation
    // ----------------------------------------------------
    const targetNotifId = notif1._id.toString();

    // User B tries to read User A's notification -> 404
    const forbiddenRead = await api(`/api/notifications/${targetNotifId}/read`, {
      method: 'PATCH',
      token: tokenB,
    });
    assert.equal(forbiddenRead.status, 404, 'Cross-user notification read must be isolated');

    // User A marks as read
    const markReadRes = await api(`/api/notifications/${targetNotifId}/read`, {
      method: 'PATCH',
      token: tokenA,
    });
    assert.equal(markReadRes.status, 200);
    assert.equal(markReadRes.data.data.notification.isRead, true);
    assert.ok(markReadRes.data.data.notification.readAt);

    // User A marks all as read
    const markAllRes = await api('/api/notifications/read-all', {
      method: 'PATCH',
      token: tokenA,
    });
    assert.equal(markAllRes.status, 200);

    // Unread count should now be 0
    const listAfterAllRead = await api('/api/notifications', { token: tokenA });
    assert.equal(listAfterAllRead.data.data.unreadCount, 0);
    pass('Notifications mark-as-read and mark-all-as-read function correctly with cross-user isolation');

    // User A deletes notification
    const deleteRes = await api(`/api/notifications/${targetNotifId}`, {
      method: 'DELETE',
      token: tokenA,
    });
    assert.equal(deleteRes.status, 200);

    const findDeleted = await Notification.findById(targetNotifId);
    assert.equal(findDeleted, null, 'Deleted notification must be removed');
    pass('Notification deletion succeeds with authorization verification');

    // ----------------------------------------------------
    // 9. Pagination & Limit Verification
    // ----------------------------------------------------
    for (let i = 1; i <= 4; i++) {
      await NotificationService.publishNotification({
        userId: studentB._id.toString(),
        title: `Commute Update #${i}`,
        message: `Commute route details ${i}`,
        category: NotificationCategory.COMMUTE,
        actionUrl: `/commute/route-${i}`,
        channels: [NotificationChannel.IN_APP],
      });
    }

    const page1Res = await api('/api/notifications?page=1&limit=2', { token: tokenB });
    assert.equal(page1Res.status, 200);
    assert.equal(page1Res.data.data.notifications.length, 2);
    assert.equal(page1Res.data.data.pagination.page, 1);
    assert.equal(page1Res.data.data.pagination.limit, 2);
    assert.ok(page1Res.data.data.pagination.total >= 4);

    const page2Res = await api('/api/notifications?page=2&limit=2', { token: tokenB });
    assert.equal(page2Res.status, 200);
    assert.equal(page2Res.data.data.notifications.length, 2);
    assert.equal(page2Res.data.data.pagination.page, 2);
    pass('Notification pagination and limit correctly segment records');

    // ----------------------------------------------------
    // 10. Deep Link Preservation & Actionability
    // ----------------------------------------------------
    const notifWithLink = page1Res.data.data.notifications[0];
    assert.ok(notifWithLink.actionUrl && notifWithLink.actionUrl.startsWith('/commute/route-'));
    pass('Actionable deep links are preserved without truncation or data leakage');

    // ----------------------------------------------------
    // 11. Malformed Notification ID Handling
    // ----------------------------------------------------
    const malformedIdRes = await api('/api/notifications/invalid-object-id/read', {
      method: 'PATCH',
      token: tokenB,
    });
    assert.equal(malformedIdRes.status, 400);
    pass('Malformed notification IDs return 400 Bad Request');

    // ----------------------------------------------------
    // 12. User Settings: Fetch & Safe Updates
    // ----------------------------------------------------
    const settingsGet = await api('/api/auth/settings', { token: tokenA });
    assert.equal(settingsGet.status, 200);
    assert.ok(settingsGet.data.data.profile);
    assert.ok(settingsGet.data.data.emergencyContact);
    assert.ok(settingsGet.data.data.notificationPreferences);
    assert.ok(settingsGet.data.data.uiPreferences);

    // Update safe fields
    const settingsPatch = await api('/api/auth/settings', {
      method: 'PATCH',
      token: tokenA,
      body: {
        fullName: 'Student A Updated',
        bio: 'Computer Science sophomore commuting daily.',
        emergencyContact: {
          name: 'Parent Emergency',
          phone: '+919876543210',
          relationship: 'Parent',
          verified: true,
        },
        uiPreferences: {
          theme: 'dark',
          highContrast: true,
          reducedMotion: true,
        },
      },
    });
    assert.equal(settingsPatch.status, 200);
    assert.equal(settingsPatch.data.data.profile.fullName, 'Student A Updated');
    assert.equal(settingsPatch.data.data.profile.bio, 'Computer Science sophomore commuting daily.');
    assert.equal(settingsPatch.data.data.emergencyContact.name, 'Parent Emergency');
    assert.equal(settingsPatch.data.data.uiPreferences.theme, 'dark');
    assert.equal(settingsPatch.data.data.uiPreferences.highContrast, true);
    pass('Safe user settings (profile, emergency contact, ui preferences) update properly');

    // ----------------------------------------------------
    // 13. Tampering Protection on Protected Settings
    // ----------------------------------------------------
    const tamperRole = await api('/api/auth/settings', {
      method: 'PATCH',
      token: tokenA,
      body: { role: 'admin' },
    });
    assert.equal(tamperRole.status, 403, 'Altering role via settings must return 403 Forbidden');

    const tamperVerified = await api('/api/auth/settings', {
      method: 'PATCH',
      token: tokenA,
      body: { isVerified: false },
    });
    assert.equal(tamperVerified.status, 403, 'Altering isVerified via settings must return 403 Forbidden');

    const tamperApproval = await api('/api/auth/settings', {
      method: 'PATCH',
      token: tokenA,
      body: { approvalStatus: 'approved' },
    });
    assert.equal(tamperApproval.status, 403, 'Altering approvalStatus via settings must return 403 Forbidden');

    const tamperEmail = await api('/api/auth/settings', {
      method: 'PATCH',
      token: tokenA,
      body: { email: 'hacker@example.com' },
    });
    assert.equal(tamperEmail.status, 403, 'Altering email via settings must return 403 Forbidden');

    const tamperMfa = await api('/api/auth/settings', {
      method: 'PATCH',
      token: tokenA,
      body: { mfaEnabled: false },
    });
    assert.equal(tamperMfa.status, 403, 'Altering mfaEnabled via settings must return 403 Forbidden');
    pass('Tampering with protected identity/role/mfa fields is strictly rejected with 403');

    // ----------------------------------------------------
    // 14. Session Revocation (tokenVersion enforcement)
    // ----------------------------------------------------
    const revokeRes = await api('/api/auth/sessions/revoke-others', {
      method: 'POST',
      token: tokenA,
    });
    assert.equal(revokeRes.status, 200);
    assert.ok(revokeRes.data.data.accessToken, 'Fresh access token returned');
    assert.ok(revokeRes.data.data.tokenVersion > 0, 'tokenVersion incremented');

    const freshToken = revokeRes.data.data.accessToken;

    // Prior tokenA must now be rejected with 401 Session has been revoked
    const oldTokenTest = await api('/api/auth/settings', { token: tokenA });
    assert.equal(oldTokenTest.status, 401);
    assert.ok(
      oldTokenTest.data.message.includes('revoked') || oldTokenTest.data.message.includes('Session'),
      'Old token must be rejected after session revocation'
    );

    // Fresh token must succeed
    const freshTokenTest = await api('/api/auth/settings', { token: freshToken });
    assert.equal(freshTokenTest.status, 200, 'Newly issued session token works seamlessly');
    pass('Session revocation immediately rejects all prior tokens and issues valid current token');

    console.log(`\n========================================`);
    console.log(`Phase 6 Tests Completed: ${passed} passed, ${failed} failed`);
    console.log(`========================================\n`);

    if (failed > 0) {
      process.exit(1);
    }
  } catch (error) {
    fail('Unhandled test failure', error);
  } finally {
    if (createdUserIds.length > 0) {
      await User.deleteMany({ _id: { $in: createdUserIds } });
      await Notification.deleteMany({ userId: { $in: createdUserIds } });
    }
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await mongoose.disconnect();
  }
}

run().catch((err) => {
  console.error('Fatal Phase 6 test execution error:', err);
  process.exit(1);
});
