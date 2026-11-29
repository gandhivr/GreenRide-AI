import http from 'http';
import mongoose from 'mongoose';
import app from '../app.js';
import { connectDB } from '../config/db.js';
import { User, UserRole, AccountStatus } from '../models/user.model.js';
import { GreenPoints, GreenPointReason } from '../models/greenPoints.model.js';
import { Achievement } from '../models/achievement.model.js';
import { generateAccessToken } from '../utils/jwt.util.js';
import { logger } from '../config/logger.js';
import { assertIsolatedTestDb } from './_testDbGuard.js';

// Never run this script against the dev database (see _testDbGuard.ts).
assertIsolatedTestDb();

async function runPhase8LeaderboardTest() {
  logger.info('============================================================');
  logger.info('STARTING GREENRIDE PHASE 8 LEADERBOARD & ACHIEVEMENTS TEST SUITE');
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

    // Create 3 Users: Alice Sharma, Bob Patel, Charlie Verma
    const userA = await User.create({
      fullName: 'Alice Sharma',
      email: `alice_${timestamp}@ljuniversity.edu.in`,
      password: 'Password123!',
      phone: '9666666661',
      role: UserRole.STUDENT,
      isVerified: true,
      accountStatus: AccountStatus.ACTIVE,
    });

    const userB = await User.create({
      fullName: 'Bob Patel',
      email: `bob_${timestamp}@ljuniversity.edu.in`,
      password: 'Password123!',
      phone: '9666666662',
      role: UserRole.STUDENT,
      isVerified: true,
      accountStatus: AccountStatus.ACTIVE,
    });

    const userC = await User.create({
      fullName: 'Charlie Verma',
      email: `charlie_${timestamp}@ljuniversity.edu.in`,
      password: 'Password123!',
      phone: '9666666663',
      role: UserRole.STUDENT,
      isVerified: true,
      accountStatus: AccountStatus.ACTIVE,
    });

    const tokenA = generateAccessToken({ userId: userA._id.toString(), role: userA.role });

    // Seed GreenPoints: User A = 500 pts, User B = 300 pts, User C = 300 pts
    await GreenPoints.create({
      userId: userA._id,
      earnedPoints: 500,
      spentPoints: 0,
      currentBalance: 500,
      reason: GreenPointReason.RIDE_COMPLETED,
    });

    await GreenPoints.create({
      userId: userB._id,
      earnedPoints: 300,
      spentPoints: 0,
      currentBalance: 300,
      reason: GreenPointReason.RIDE_COMPLETED,
    });

    await GreenPoints.create({
      userId: userC._id,
      earnedPoints: 300,
      spentPoints: 0,
      currentBalance: 300,
      reason: GreenPointReason.RIDE_COMPLETED,
    });

    const titleA = `Eco Pioneer ${timestamp}`;

    // Seed Achievement for User A
    const achA = await Achievement.create({
      userId: userA._id,
      badgeType: 'FIRST_RIDE',
      title: titleA,
      description: 'Completed first green ride on campus',
      earnedAt: new Date(),
    });

    // 1. GET /api/leaderboard Ranking & Tie-breaking
    const resLeaderboard = await fetch(`${serverUrl}/api/leaderboard`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    const jsonLeaderboard: any = await resLeaderboard.json();

    if (resLeaderboard.status === 200 && jsonLeaderboard.data.leaderboard.length >= 3) {
      const topItem = jsonLeaderboard.data.leaderboard[0];
      if (topItem && topItem.displayName === 'Alice S.' && topItem.points === 500) {
        logger.info('  ✅ PASS [1]: Leaderboard correctly ranks User A ("Alice S.", 500 pts) at rank #1');
        passed++;
      } else {
        logger.error(`  ❌ FAIL [1]: Leaderboard ranking incorrect: ${JSON.stringify(topItem)}`);
        failed++;
      }
    } else {
      logger.error(`  ❌ FAIL [1]: GET /api/leaderboard failed (${resLeaderboard.status})`);
      failed++;
    }

    // 2. Privacy Projection Check (Name format e.g. "Alice S.", no email/phone)
    const itemA = jsonLeaderboard.data.leaderboard.find((i: any) => i.displayName === 'Alice S.');
    if (itemA && itemA.displayName === 'Alice S.' && !itemA.email && !itemA.phone) {
      logger.info('  ✅ PASS [2]: Leaderboard projects privacy display name ("Alice S.") and omits email/phone');
      passed++;
    } else {
      logger.error(`  ❌ FAIL [2]: Privacy projection failed. Item: ${JSON.stringify(itemA)}`);
      failed++;
    }

    // 3. GET /api/achievements for User A
    const resAchieve = await fetch(`${serverUrl}/api/achievements`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    const jsonAchieve: any = await resAchieve.json();

    if (resAchieve.status === 200 && jsonAchieve.data.achievements.length >= 1) {
      logger.info(`  ✅ PASS [3]: GET /api/achievements returned ${jsonAchieve.data.achievements.length} earned badges`);
      passed++;
    } else {
      logger.error(`  ❌ FAIL [3]: GET /api/achievements failed (${resAchieve.status})`);
      failed++;
    }

    // 4. Achievement Unique Index (Prevent Duplicate Title Grants)
    let dupError = false;
    try {
      await Achievement.create({
        userId: userB._id,
        badgeType: 'MILESTONE_10',
        title: titleA, // Duplicate title
        description: 'Duplicate title attempt',
        earnedAt: new Date(),
      });
    } catch (e: any) {
      if (e.code === 11000) dupError = true;
    }

    if (dupError) {
      logger.info('  ✅ PASS [4]: Achievement unique index on title prevents duplicate badge title grants (E11000)');
      passed++;
    } else {
      logger.error('  ❌ FAIL [4]: Duplicate title achievement grant allowed!');
      failed++;
    }

    // Clean up
    await Promise.all([
      User.deleteMany({ _id: { $in: [userA._id, userB._id, userC._id] } }),
      GreenPoints.deleteMany({ userId: { $in: [userA._id, userB._id, userC._id] } }),
      Achievement.deleteMany({ _id: achA._id }),
    ]);

    server.close();
    await mongoose.disconnect();

    logger.info('============================================================');
    logger.info(`PHASE 8 LEADERBOARD SUITE COMPLETE: ${passed} PASSED, ${failed} FAILED`);
    logger.info('============================================================');

    setTimeout(() => process.exit(failed === 0 ? 0 : 1), 100);
  } catch (err: any) {
    logger.error(`❌ Unexpected error during Phase 8 test: ${err.message}`);
    if (server!) server.close();
    process.exit(1);
  }
}

runPhase8LeaderboardTest();
