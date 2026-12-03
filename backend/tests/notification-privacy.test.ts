import './helpers.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setupTestDb, startTestServer, disconnectDb, type TestServer } from './helpers.js';
import { adminToken } from './admin-fixtures.js';

/**
 * A student-ID submission (type STUDENT_VERIFICATION) is a reviewer's work item. It is stored under
 * the STUDENT's id, but it is not one of the student's notifications: the student must not list it,
 * count it as unread, mark it read, or delete it. Deleting it used to take a pending submission out
 * of the reviewer queue (or remove a decided record).
 */
let srv: TestServer;
const M: Record<string, any> = {};
const PASSWORD = 'Privacy-Test-1';

before(async () => {
  await setupTestDb();
  srv = await startTestServer();
  M.User = (await import('../src/models/user.model.js')).User;
  M.Notification = (await import('../src/models/notification.model.js')).Notification;
});
after(async () => {
  await srv.close();
  await disconnectDb();
});

let n = 0;
async function studentWithSubmission(status: 'pending' | 'approved' = 'pending') {
  const email = `notif.privacy.${Date.now().toString(36)}${++n}@greenride.test`;
  const user = await M.User.create({ fullName: 'Synthetic Privacy Person', email, password: PASSWORD, role: 'Student', isVerified: true });
  const submission = await M.Notification.create({
    userId: user._id,
    type: 'STUDENT_VERIFICATION',
    title: 'Student ID: Synthetic Privacy Person',
    message: 'Student ID for Synthetic Privacy Person is waiting for a reviewer.',
    status,
    verifiedByAI: false,
    studentDetails: { fullName: user.fullName, email, university: 'LJ University' },
  });
  const own = await M.Notification.create({ userId: user._id, title: 'Your ride was confirmed', message: 'See you at the pickup point.', category: 'RIDE' });
  const { token } = await srv.login(email, PASSWORD);
  return { user, submission, own, token };
}

test('the student does not see a STUDENT_VERIFICATION item in their list or unread count', async () => {
  const { submission, own, token } = await studentWithSubmission();
  const list = await srv.api('/notifications', { token });
  assert.equal(list.status, 200, JSON.stringify(list.json));
  const ids = list.json.data.notifications.map((x: any) => String(x._id));
  assert.ok(!ids.includes(String(submission._id)), 'the reviewer work item is not in the student list');
  assert.ok(ids.includes(String(own._id)), 'the student still sees their own notifications');
  assert.equal(list.json.data.pagination.total, 1);
  assert.equal(list.json.data.unreadCount, 1, 'only the student’s own notification is unread');
  const unreadOnly = await srv.api('/notifications?isRead=false', { token });
  assert.deepEqual(unreadOnly.json.data.notifications.map((x: any) => String(x._id)), [String(own._id)]);
});

test('the student cannot mark a STUDENT_VERIFICATION item read, one by one or with "mark all"', async () => {
  const { submission, own, token } = await studentWithSubmission();
  const one = await srv.api(`/notifications/${submission._id}/read`, { method: 'PATCH', token });
  assert.equal(one.status, 404, JSON.stringify(one.json));
  const all = await srv.api('/notifications/read-all', { method: 'PATCH', token });
  assert.equal(all.status, 200);
  assert.equal(all.json.data.modifiedCount, 1, 'only the student’s own notification');
  assert.equal((await M.Notification.findById(submission._id)).isRead, false);
  assert.equal((await M.Notification.findById(own._id)).isRead, true);
});

test('the student cannot delete a pending submission; it stays in the reviewer queue', async () => {
  const { submission, own, token } = await studentWithSubmission();
  const del = await srv.api(`/notifications/${submission._id}`, { method: 'DELETE', token });
  assert.equal(del.status, 404, JSON.stringify(del.json));
  assert.ok(await M.Notification.exists({ _id: submission._id }), 'the submission still exists');

  const { token: reviewer } = await adminToken(srv, 'verification_reviewer');
  const queue = await srv.api('/verification/pending', { token: reviewer });
  assert.equal(queue.status, 200, JSON.stringify(queue.json));
  assert.ok(
    queue.json.data.notifications.some((x: any) => String(x._id) === String(submission._id)),
    'the reviewer still has the submission to decide'
  );
  // The student's own notifications can still be deleted.
  assert.equal((await srv.api(`/notifications/${own._id}`, { method: 'DELETE', token })).status, 200);
});

test('a decided submission cannot be deleted by the student either', async () => {
  const { submission, token } = await studentWithSubmission('approved');
  const del = await srv.api(`/notifications/${submission._id}`, { method: 'DELETE', token });
  assert.equal(del.status, 404, JSON.stringify(del.json));
  assert.equal((await M.Notification.findById(submission._id)).status, 'approved');
});
