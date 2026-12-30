import { test } from "node:test";
import assert from "node:assert/strict";
import { createServerWaker } from "./wake-server.ts";

test("callers share one request while the server is starting", async () => {
  let calls = 0;
  let finish: (r: { ok: boolean }) => void = () => undefined;
  const wake = createServerWaker(() => {
    calls++;
    return new Promise((r) => (finish = r));
  });
  const first = wake();
  const second = wake();
  finish({ ok: true });
  await Promise.all([first, second]);
  assert.equal(calls, 1);
});

test("an awake server is not asked again for 10 minutes, then it is", async () => {
  let calls = 0;
  let clock = 0;
  const wake = createServerWaker(
    async () => {
      calls++;
      return { ok: true };
    },
    () => clock,
  );
  await wake();
  clock = 9 * 60_000;
  await wake();
  assert.equal(calls, 1);
  clock = 11 * 60_000;
  await wake();
  assert.equal(calls, 2);
});

test("a failed or refused request never throws and is retried next time", async () => {
  const answers: Array<() => Promise<{ ok: boolean }>> = [
    () => Promise.reject(new Error("offline")),
    async () => ({ ok: false }),
    async () => ({ ok: true }),
  ];
  let calls = 0;
  const wake = createServerWaker(() => answers[calls++]());
  await wake();
  await wake();
  await wake();
  await wake();
  assert.equal(calls, 3);
});
