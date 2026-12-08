import './helpers.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { io as ioClient, Socket } from 'socket.io-client';
import { setupTestDb, startTestServer, disconnectDb, TEST_ACCOUNTS, TestServer } from './helpers.js';

/**
 * M2 (failing-first for N11): suspending (or blocking) an account must also end the user's open
 * real-time connection — chat, live location and notifications — not only their HTTP token.
 */
let server: TestServer;
const M: Record<string, any> = {};

before(async () => {
  await setupTestDb();
  server = await startTestServer();
  M.User = (await import('../src/models/user.model.js')).User;
  M.Admin = (await import('../src/services/admin.service.js')).AdminService;
});

after(async () => {
  await server.close();
  await disconnectDb();
});

function connect(token: string): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const s = ioClient(server.baseUrl, { auth: { token }, transports: ['websocket'], forceNew: true, reconnection: false });
    s.once('connect', () => resolve(s));
    s.once('connect_error', reject);
  });
}

test('suspending a student closes their open live connection immediately', async () => {
  const { token } = await server.login(TEST_ACCOUNTS.student.email, TEST_ACCOUNTS.student.password);
  const socket = await connect(token);
  const closed = new Promise<boolean>((resolve) => {
    const timer = setTimeout(() => resolve(false), 3000);
    socket.once('disconnect', () => {
      clearTimeout(timer);
      resolve(true);
    });
  });

  const admin = await M.User.findOne({ email: TEST_ACCOUNTS.admin.email });
  const student = await M.User.findOne({ email: TEST_ACCOUNTS.student.email });
  try {
    await M.Admin.suspendUser(admin._id.toString(), student._id.toString(), 'Synthetic test suspension');
    assert.equal(await closed, true, "the suspended user's socket must be disconnected");
    const me = await server.api('/auth/me', { token });
    assert.ok([401, 403].includes(me.status), `old token rejected over HTTP (got ${me.status})`);
  } finally {
    socket.disconnect();
    await M.Admin.reactivateUser(admin._id.toString(), student._id.toString(), 'Synthetic test cleanup');
  }
});
