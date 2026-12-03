import './helpers.js';
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setupTestDb, disconnectDb } from './helpers.js';

/**
 * N55 (privacy): the test runner (src/scripts/with-test-replica.mjs) must pin STUDENT_MASTER_SEED_FILE
 * to an empty synthetic roster in its own temp folder. Without that pin, connectDB() auto-seeds
 * whatever backend/private_data/ljStudents.json holds (the real roster) into the throwaway test DB.
 *
 * Safety: when the pin is missing or points anywhere else, these tests FAIL WITHOUT importing the
 * roster module or connecting, so a failing run never loads private data into this process.
 */

// The fictional records kept in source (src/data/ljStudents.data.ts DEMO_RECORDS).
const DEMO_ENROLLMENTS = ['2024CS101', '2024CS102', '2024CS103', '2024CS104', '2024CS105'];
// Synthetic StudentMaster rows written by src/scripts/seed-test-accounts.ts (sourceFile below).
const TEST_SEEDER_SOURCE = 'System Test Seeder';

function insideDir(dir: string, file: string): boolean {
  const rel = path.relative(path.resolve(dir), path.resolve(file));
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
}

/** Why the roster is not safe to load, or null when the runner pinned it to its temp folder. */
function pinProblem(): string | null {
  const configured = process.env.STUDENT_MASTER_SEED_FILE;
  if (!configured) return 'STUDENT_MASTER_SEED_FILE is not set by the test runner';
  const resolved = path.resolve(process.cwd(), configured);
  if (/private_data/i.test(resolved)) return 'STUDENT_MASTER_SEED_FILE points at private_data';
  if (!insideDir(os.tmpdir(), resolved)) return 'STUDENT_MASTER_SEED_FILE is outside the OS temp folder';
  return null;
}

let connected = false;
after(async () => {
  if (connected) await disconnectDb();
});

test('runner pins STUDENT_MASTER_SEED_FILE to an empty roster file inside the OS temp folder', () => {
  const problem = pinProblem();
  assert.equal(problem, null, problem ?? undefined);
  const resolved = path.resolve(process.cwd(), process.env.STUDENT_MASTER_SEED_FILE!);
  assert.ok(fs.existsSync(resolved), 'the pinned roster file exists');
  assert.deepEqual(JSON.parse(fs.readFileSync(resolved, 'utf8')), [], 'the pinned roster file holds no records');
});

test('the loaded roster (ALL_LJ_STUDENTS) holds only the fictional demo records', async () => {
  const problem = pinProblem();
  if (problem) assert.fail(`refusing to load the roster module: ${problem}`);
  const { ALL_LJ_STUDENTS } = await import('../src/data/ljStudents.data.js');
  assert.deepEqual(
    ALL_LJ_STUDENTS.map((r) => r.enrollmentNumber).sort(),
    [...DEMO_ENROLLMENTS].sort(),
  );
});

test('connectDB auto-seeds only synthetic StudentMaster rows into the test database', async () => {
  const problem = pinProblem();
  if (problem) assert.fail(`refusing to connect (connectDB would seed the roster): ${problem}`);
  await setupTestDb();
  connected = true;
  const { StudentMaster } = await import('../src/models/studentMaster.model.js');
  const rows = await StudentMaster.find({}, { enrollmentNumber: 1, sourceFile: 1 }).lean();
  const autoSeeded = rows
    .filter((r: { sourceFile?: string }) => r.sourceFile !== TEST_SEEDER_SOURCE)
    .map((r: { enrollmentNumber: string }) => r.enrollmentNumber)
    .sort();
  assert.deepEqual(autoSeeded, [...DEMO_ENROLLMENTS].sort());
  assert.ok(rows.length <= DEMO_ENROLLMENTS.length + 4, `at most demo + 4 test-seeder rows (got ${rows.length})`);
});
