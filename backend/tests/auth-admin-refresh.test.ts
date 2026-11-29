import { setupTestDb, disconnectDb } from './helpers.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'crypto';

// Regression: refreshing a session dropped the admin role and the "MFA verified" claim,
// so admins with MFA were rejected right after their first token refresh.
before(async () => { await setupTestDb(); });
after(async () => { await disconnectDb(); });

test('refreshing an MFA-verified admin session keeps adminRole and mfaVerified', async () => {
  const { User } = await import('../src/models/user.model.js');
  const { AuthService } = await import('../src/services/auth.service.js');
  const { generateRefreshToken, verifyAccessToken, verifyRefreshToken } = await import('../src/utils/jwt.util.js');

  const admin: any = await User.findOne({ email: 'admin@greenride.ai' });
  assert.ok(admin, 'seeded admin exists');
  const original = generateRefreshToken({
    userId: admin._id.toString(), role: admin.role, adminRole: 'system_admin', mfaVerified: true,
    tokenVersion: admin.tokenVersion || 0, jti: crypto.randomUUID(),
  } as any);
  admin.refreshToken = original;
  await admin.save();

  const tokens = await AuthService.refreshTokens(original);
  const access = verifyAccessToken(tokens.accessToken);
  const refresh = verifyRefreshToken(tokens.refreshToken);
  assert.equal(access.mfaVerified, true, 'access token keeps mfaVerified');
  assert.equal(access.adminRole, 'system_admin', 'access token keeps adminRole');
  assert.equal(refresh.mfaVerified, true, 'rotated refresh token keeps mfaVerified');
});

test('refreshing a normal student session does not grant mfaVerified', async () => {
  const { User } = await import('../src/models/user.model.js');
  const { AuthService } = await import('../src/services/auth.service.js');
  const { generateRefreshToken, verifyAccessToken } = await import('../src/utils/jwt.util.js');

  const student: any = await User.findOne({ email: 'student@greenride.ai' });
  const original = generateRefreshToken({
    userId: student._id.toString(), role: student.role, tokenVersion: student.tokenVersion || 0, jti: crypto.randomUUID(),
  } as any);
  student.refreshToken = original;
  await student.save();

  const tokens = await AuthService.refreshTokens(original);
  const access = verifyAccessToken(tokens.accessToken);
  assert.notEqual(access.mfaVerified, true);
  assert.equal(access.adminRole, undefined);
});

test('refresh takes adminRole from the database, not from the old token', async () => {
  const { User } = await import('../src/models/user.model.js');
  const { AuthService } = await import('../src/services/auth.service.js');
  const { generateRefreshToken, verifyAccessToken } = await import('../src/utils/jwt.util.js');

  const admin: any = await User.findOne({ email: 'admin@greenride.ai' });
  const original = generateRefreshToken({
    userId: admin._id.toString(), role: admin.role, adminRole: 'system_admin', mfaVerified: true,
    tokenVersion: admin.tokenVersion || 0, jti: crypto.randomUUID(),
  } as any);
  admin.refreshToken = original;
  admin.adminRole = 'support_operator';
  await admin.save();

  const tokens = await AuthService.refreshTokens(original);
  assert.equal(verifyAccessToken(tokens.accessToken).adminRole, 'support_operator');
  await User.updateOne({ _id: admin._id }, { adminRole: 'system_admin' });
});
