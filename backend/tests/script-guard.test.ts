import './helpers.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assertIsolatedTestDb } from '../src/scripts/_testDbGuard.js';

function run(env: Record<string, string | undefined>) {
  const logs: string[] = [];
  let code: number | undefined;
  assertIsolatedTestDb(
    env,
    (c) => {
      code = c;
    },
    (m) => logs.push(m)
  );
  return { code, logs };
}

test('passes for an isolated *_test database', () => {
  assert.equal(run({ MONGO_URI: 'mongodb://127.0.0.1:27017/greenride_test' }).code, undefined);
  assert.equal(run({ MONGO_URI: 'mongodb://127.0.0.1:5555/phase3c_test?replicaSet=x' }).code, undefined);
});

test('refuses the dev database with a clear message and exit code 1', () => {
  const r = run({ MONGO_URI: 'mongodb://localhost:27017/greenride_db' });
  assert.equal(r.code, 1);
  assert.match(r.logs.join('\n'), /greenride_db/);
  assert.match(r.logs.join('\n'), /ALLOW_SCRIPT_ON_DEV_DB/);
});

test('refuses when MONGO_URI is missing or unparsable', () => {
  assert.equal(run({}).code, 1);
  assert.equal(run({ MONGO_URI: 'not a uri' }).code, 1);
});

test('does not mistake a "test" in the host or credentials for the database name', () => {
  assert.equal(run({ MONGO_URI: 'mongodb://test:test@localhost:27017/greenride_db' }).code, 1);
  assert.equal(run({ MONGO_URI: 'mongodb://testhost:27017/greenride_db' }).code, 1);
});

test('ALLOW_SCRIPT_ON_DEV_DB=true overrides the refusal (only exactly "true")', () => {
  assert.equal(run({ MONGO_URI: 'mongodb://localhost:27017/greenride_db', ALLOW_SCRIPT_ON_DEV_DB: 'true' }).code, undefined);
  assert.equal(run({ MONGO_URI: 'mongodb://localhost:27017/greenride_db', ALLOW_SCRIPT_ON_DEV_DB: '1' }).code, 1);
});

test('requires a LOCAL host as well: a remote host with a test-looking db name is refused', () => {
  for (const uri of [
    'mongodb://db.example.com:27017/contest',
    'mongodb+srv://u:p@cluster0.mongodb.net/latest-test',
    'mongodb://prod.example.com/greenride_test',
    'mongodb://127.0.0.1:27017,db.example.com:27017/greenride_test',
    'mongodb://localhost.evil.com/greenride_test',
  ]) {
    const r = run({ MONGO_URI: uri });
    assert.equal(r.code, 1, uri);
    assert.match(r.logs.join('\n'), /local/i, uri);
  }
});

test('ALLOW_SCRIPT_ON_DEV_DB=true still overrides the host check', () => {
  assert.equal(run({ MONGO_URI: 'mongodb://db.example.com/greenride_test', ALLOW_SCRIPT_ON_DEV_DB: 'true' }).code, undefined);
});
