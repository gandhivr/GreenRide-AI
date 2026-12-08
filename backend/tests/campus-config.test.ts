/** M5 (N19): one campus/gate/meeting-point source, served to the app; the endpoint classifier. */
import './helpers.js';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { setupTestDb, startTestServer, disconnectDb, TEST_ACCOUNTS, type TestServer } from './helpers.js';

let server: TestServer;
let C: typeof import('../src/config/campus.js');

before(async () => {
  await setupTestDb();
  server = await startTestServer();
  C = await import('../src/config/campus.js');
});

after(async () => {
  await server.close();
  await disconnectDb();
});

test('GET /api/geo/campus needs a signed-in user and returns the provisional config', async () => {
  const anon = await server.api('/geo/campus');
  assert.equal(anon.status, 401);

  const { token } = await server.login(TEST_ACCOUNTS.student.email, TEST_ACCOUNTS.student.password);
  const r = await server.api('/geo/campus', { token });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.match(r.headers.get('cache-control') || '', /private/);
  const cfg = r.json.data;
  assert.equal(cfg.provisional, true);
  assert.equal(cfg.passengerPolicy, 'any_lj');
  const main = cfg.campuses.find((c: any) => c.id === 'lj-main');
  assert.ok(main);
  assert.deepEqual(main.gates.map((g: any) => g.id), ['lj-main-gate', 'lj-sanand-gate']);
  const gate = main.gates[0];
  assert.equal(gate.name, 'LJ Campus Main Gate');
  assert.deepEqual([gate.lat, gate.lng], [22.9975, 72.4888]);
  assert.ok(cfg.meetingPoints.some((p: any) => p.id === 'iscon' && p.lat === 23.0273 && p.lng === 72.5075));
  assert.ok(cfg.institutes.some((i: any) => i.code === 'DEMO-INST' && i.synthetic === true));
});

test('validateCampusConfig rejects duplicate ids, a gate outside its campus and an institute with an unknown campus', () => {
  const base = C.getCampusConfig();
  const clone = () => JSON.parse(JSON.stringify(base));

  const dup = clone();
  dup.campuses[0].gates.push({ ...dup.campuses[0].gates[0] });
  assert.throws(() => C.validateCampusConfig(dup), /duplicate/);

  const far = clone();
  far.campuses[0].gates[1] = { id: 'far-gate', name: 'Far', address: 'Far', lat: 23.1, lng: 72.6 };
  assert.throws(() => C.validateCampusConfig(far), /outside the radius/);

  const inst = clone();
  inst.institutes.push({ code: 'X-INST', name: 'X', campusIds: ['no-such-campus'] });
  assert.throws(() => C.validateCampusConfig(inst), /unknown campus/);
});

test('classifyEndpoint: gate, near-gate, forged id, moved id, on-campus non-gate, outside', () => {
  const at = (lat: number, lng: number): [number, number] => [lng, lat];
  const code = (fn: () => unknown) => {
    try {
      fn();
      return 'no error';
    } catch (e: any) {
      return e.code ?? e.message;
    }
  };
  const gate = C.classifyEndpoint(at(22.9975, 72.4888), 'lj-main-gate');
  assert.equal(gate.kind, 'gate');
  assert.equal(gate.kind === 'gate' && gate.campus.id, 'lj-main');

  const near = C.classifyEndpoint(at(22.99777, 72.4888));
  assert.equal(near.kind === 'gate' && near.gate.id, 'lj-main-gate', 'within 50 m, no id given');

  assert.equal(code(() => C.classifyEndpoint(at(22.9975, 72.4888), 'lj-fake-gate')), 'UNKNOWN_GATE');
  assert.equal(code(() => C.classifyEndpoint(at(23.0273, 72.5075), 'lj-main-gate')), 'GATE_LOCATION_MISMATCH');
  assert.equal(code(() => C.classifyEndpoint(at(22.9965, 72.4895))), 'GATE_REQUIRED', 'the old canteen chip');
  assert.equal(code(() => C.classifyEndpoint(at(22.9912, 72.4862))), 'GATE_REQUIRED', 'the old web form default (0.75 km off)');
  assert.equal(C.classifyEndpoint(at(23.0273, 72.5075)).kind, 'outside');
});

test('PASSENGER_INSTITUTE_POLICY: default any_lj, accepts the three values, rejects anything else', () => {
  const saved = process.env.PASSENGER_INSTITUTE_POLICY;
  try {
    delete process.env.PASSENGER_INSTITUTE_POLICY;
    assert.equal(C.passengerInstitutePolicy(), 'any_lj');
    for (const v of ['any_lj', 'same_campus', 'same_institute']) {
      process.env.PASSENGER_INSTITUTE_POLICY = v;
      assert.equal(C.passengerInstitutePolicy(), v);
    }
    process.env.PASSENGER_INSTITUTE_POLICY = 'everyone';
    assert.throws(() => C.passengerInstitutePolicy(), /PASSENGER_INSTITUTE_POLICY/);
  } finally {
    if (saved === undefined) delete process.env.PASSENGER_INSTITUTE_POLICY;
    else process.env.PASSENGER_INSTITUTE_POLICY = saved;
  }
});

test('resolveInstituteCode matches exactly (case-insensitive), never fuzzily', () => {
  assert.equal(C.resolveInstituteCode('demo-inst'), 'DEMO-INST');
  assert.equal(C.resolveInstituteCode(' DEMO-INST '), 'DEMO-INST');
  assert.equal(C.resolveInstituteCode('DEMO'), null);
  assert.equal(C.resolveInstituteCode('LJ University'), null);
  assert.equal(C.resolveInstituteCode(undefined), null);
});
