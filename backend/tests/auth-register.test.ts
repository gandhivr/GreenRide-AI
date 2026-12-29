import './helpers.js';
import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { setupTestDb, startTestServer, disconnectDb, type TestServer } from './helpers.js';

let server: TestServer;

before(async () => {
  process.env.SMTP_HOST = '';
  process.env.SMTP_USER = '';
  process.env.SMTP_PASS = '';
  await setupTestDb();
  server = await startTestServer();
});

after(async () => {
  await server.close();
  await disconnectDb();
});

for (const role of ['student', 'driver'] as const) {
  test(`re-registering a pending ${role} email never replaces the original account`, async () => {
    const email = `victim.${role}@example.com`;
    const { User } = await import('../src/models/user.model.js');

    const first = await server.api(`/auth/register/${role}`, {
      method: 'POST',
      body: { fullName: 'Victim Person', email, password: 'VictimPass123!' },
    });
    assert.equal(first.status, 201);
    const original = await User.findOne({ email });
    assert.ok(original);

    // Within the cooldown -> same success response, silently, no new code (nothing changes)
    const sentAtBefore = (await User.findOne({ email }).select('+otpLastSentAt'))!.otpLastSentAt!.getTime();
    const tooSoon = await server.api(`/auth/register/${role}`, {
      method: 'POST',
      body: { fullName: 'Attacker', email, password: 'AttackerPass123!' },
    });
    assert.equal(tooSoon.status, first.status);
    assert.equal((await User.findOne({ email }).select('+otpLastSentAt'))!.otpLastSentAt!.getTime(), sentAtBefore);
    assert.deepEqual(Object.keys(tooSoon.json.data.user).sort(), Object.keys(first.json.data.user).sort());
    assert.equal(tooSoon.json.data.user.fullName, 'Attacker');
    assert.equal(typeof tooSoon.json.data.hint, 'string');
    assert.match(tooSoon.json.data.hint, /password from your first attempt/);

    await User.updateOne({ email }, { otpLastSentAt: new Date(Date.now() - 120_000) });
    const second = await server.api(`/auth/register/${role}`, {
      method: 'POST',
      body: { fullName: 'Attacker', email, password: 'AttackerPass123!' },
    });
    assert.equal(second.status, 201);
    // Pending response is built from the SUBMITTED data only: no stored name, id or counters leak.
    assert.equal(JSON.stringify(second.json).includes('Victim Person'), false);
    assert.equal(second.json.data.user._id, undefined);
    assert.equal(second.json.data.user.otpAttempts, undefined);
    assert.equal(second.json.data.user.email, email);
    assert.equal(second.json.data.user.fullName, 'Attacker');

    const after = await User.findOne({ email });
    assert.equal(String(after!._id), String(original!._id));
    assert.equal(after!.fullName, 'Victim Person');
    assert.equal(await User.countDocuments({ email }), 1);

    await User.updateOne({ email }, { isVerified: true });
    const good = await server.api('/auth/login', { method: 'POST', body: { email, password: 'VictimPass123!' } });
    assert.equal(good.status, 200);
    const bad = await server.api('/auth/login', { method: 'POST', body: { email, password: 'AttackerPass123!' } });
    assert.equal(bad.status, 401);
  });
}

test('the optional phone number is saved on a new student account, and a bad one is refused', async () => {
  const { User } = await import('../src/models/user.model.js');
  const register = (email: string, phone?: string) =>
    server.api('/auth/register/student', { method: 'POST', body: { fullName: 'Phone Person', email, password: 'PhonePass123!', phone } });

  assert.equal((await register('phone.good@example.com', '+91 98765 43210')).status, 201);
  assert.equal((await User.findOne({ email: 'phone.good@example.com' }))!.phone, '+919876543210');

  assert.equal((await register('phone.none@example.com')).status, 201);
  assert.equal((await User.findOne({ email: 'phone.none@example.com' }))!.phone, '');

  const bad = await register('phone.bad@example.com', '12');
  assert.equal(bad.status, 400);
  assert.equal(bad.json.code, 'INVALID_PHONE');
  assert.equal(await User.countDocuments({ email: 'phone.bad@example.com' }), 0);

  // Re-registering a pending email must not change the stored number either.
  await User.updateOne({ email: 'phone.good@example.com' }, { otpLastSentAt: new Date(Date.now() - 120_000) });
  assert.equal((await register('phone.good@example.com', '+91 11111 11111')).status, 201);
  assert.equal((await User.findOne({ email: 'phone.good@example.com' }))!.phone, '+919876543210');
});
