import { setupTestDb, startTestServer, disconnectDb, type TestServer } from './helpers.js';
import { adminToken } from './admin-fixtures.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

// The student-ID review queue returns ID card images and OCR text, so (per the owner's
// decision) only System Admins and Verification Reviewers may use it.
let srv: TestServer;
before(async () => { await setupTestDb(); srv = await startTestServer(); });
after(async () => { await srv.close(); await disconnectDb(); });

test('support and safety operators cannot open the student ID review queue', async () => {
  for (const role of ['support_operator', 'safety_operator']) {
    const { token } = await adminToken(srv, role);
    const r = await srv.api('/verification/pending', { token });
    assert.equal(r.status, 403, `${role} must be refused`);
    const approve = await srv.api('/verification/approve/000000000000000000000000', { method: 'POST', token });
    assert.equal(approve.status, 403, `${role} must not approve students`);
  }
});

test('system admins and verification reviewers can open the queue', async () => {
  for (const role of ['system_admin', 'verification_reviewer']) {
    const { token } = await adminToken(srv, role);
    const r = await srv.api('/verification/pending', { token });
    assert.equal(r.status, 200, `${role} must be allowed`);
  }
});
