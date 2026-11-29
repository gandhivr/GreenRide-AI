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
