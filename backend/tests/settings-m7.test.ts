import { setupTestDb, startTestServer, disconnectDb, type TestServer } from './helpers.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

/**
 * M7 / F4 (failing-first): the settings API the real settings pages now use. Each rule here was
 * wrong before: the client could mark its emergency contact "verified", any text was accepted as
 * a phone, a half-filled emergency contact was saved, SMS could be switched on although no SMS is
 * ever sent, a partial uiPreferences patch reset the theme, and the name lock had no error code.
 */
let srv: TestServer;
const M: Record<string, any> = {};
before(async () => {
  await setupTestDb();
  srv = await startTestServer();
  M.User = (await import('../src/models/user.model.js')).User;
});
after(async () => {
  await srv.close();
  await disconnectDb();
});

let n = 0;
async function student(extra: Record<string, unknown> = {}) {
  const email = `settings.m7.${Date.now().toString(36)}${++n}@ljuniversity.edu.in`;
  const user = await M.User.create({ fullName: 'Synthetic Settings Rider', email, password: 'Settings-Test-1', isVerified: true, ...extra });
  const { token } = await srv.login(email, 'Settings-Test-1');
  return { user, token };
}
const patch = (token: string, body: unknown) => srv.api('/auth/settings', { method: 'PATCH', token, body });

test('an emergency contact is saved, normalised and never reported as verified', async () => {
  const { token } = await student();
  const r = await patch(token, { emergencyContact: { name: 'Synthetic Parent', relationship: 'Parent', phone: '+91 98765-43210', verified: true } });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  const g = await srv.api('/auth/settings', { token });
  assert.equal(g.json.data.emergencyContact.phone, '+919876543210');
  assert.equal(g.json.data.emergencyContact.verified, false, 'the client cannot mark the contact verified');
});

test('an invalid phone is refused with INVALID_PHONE; a half-filled contact with EMERGENCY_CONTACT_INCOMPLETE', async () => {
  const { token } = await student();
  const bad = await patch(token, { phone: 'call me maybe' });
  assert.equal(bad.status, 400);
  assert.equal(bad.json.code, 'INVALID_PHONE');
  const half = await patch(token, { emergencyContact: { name: 'Only A Name', phone: '' } });
  assert.equal(half.status, 400);
  assert.equal(half.json.code, 'EMERGENCY_CONTACT_INCOMPLETE');
  const cleared = await patch(token, { emergencyContact: { name: '', phone: '', relationship: '' } });
  assert.equal(cleared.status, 200, 'clearing both is allowed');
});

test('an unchanged legacy phone still saves with other changes', async () => {
  const { token } = await student({ phone: 'legacy 123' });
  const r = await patch(token, { phone: 'legacy 123', notificationPreferences: { categories: { commuteAlerts: false } } });
  assert.equal(r.status, 200, JSON.stringify(r.json));
});

test('SMS cannot be switched on and ride/safety updates stay on', async () => {
  const { token } = await student();
  const r = await patch(token, { notificationPreferences: { channels: { sms: true }, categories: { rideUpdates: false, safetyAlerts: false, systemAnnouncements: false } } });
  assert.equal(r.status, 200);
  const np = r.json.data.notificationPreferences;
  assert.equal(np.channels.sms, false);
  assert.equal(np.categories.rideUpdates, true);
  assert.equal(np.categories.safetyAlerts, true);
  assert.equal(np.categories.systemAnnouncements, false, 'the switches the page offers still work');
});

test('a partial uiPreferences patch keeps the other fields', async () => {
  const { token } = await student();
  await patch(token, { uiPreferences: { theme: 'dark', highContrast: true } });
  const r = await patch(token, { uiPreferences: { reducedMotion: true } });
  assert.equal(r.status, 200);
  assert.deepEqual(
    { theme: r.json.data.uiPreferences.theme, highContrast: r.json.data.uiPreferences.highContrast, reducedMotion: r.json.data.uiPreferences.reducedMotion },
    { theme: 'dark', highContrast: true, reducedMotion: true },
  );
});

test('an identity-linked name is reported locked and a rename gets NAME_LOCKED', async () => {
  const { token } = await student({ studentVerification: { status: 'roster_verified', at: new Date() } });
  const g = await srv.api('/auth/settings', { token });
  assert.equal(g.json.data.profile.nameLocked, true);
  const r = await patch(token, { fullName: 'Someone Else Entirely' });
  assert.equal(r.status, 409);
  assert.equal(r.json.code, 'NAME_LOCKED');
});
