import { beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { registerHooks } from "node:module";
import type { Socket } from "socket.io-client";

// The app imports its files without ".ts"; plain Node needs it.
registerHooks({
  resolve: (name, context, next) =>
    next(
      /^\.\.?\/[\w/-]+$/.test(name) && !context.parentURL?.includes("node_modules")
        ? `${name}.ts`
        : name,
      context,
    ),
});
const { currentToken, retryWhenRefused } = await import("./live-socket.ts");

let stored: Map<string, string>;
let asked: string[];
/** The tokens the live connection signed in with, one per attempt. */
let signIns: string[];

beforeEach(() => {
  stored = new Map([
    ["accessToken", "old"],
    ["refreshToken", "r1"],
  ]);
  asked = [];
  signIns = [];
  Object.assign(globalThis, {
    localStorage: {
      getItem: (k: string) => stored.get(k) ?? null,
      setItem: (k: string, v: string) => void stored.set(k, v),
    },
    // The server: the token "old" has expired.
    fetch: async (url: string, init: RequestInit) => {
      asked.push(url.replace(/^.*\/api/, ""));
      if (url.endsWith("/auth/refresh-token"))
        return Response.json({ data: { accessToken: "new", refreshToken: "r2" } });
      const expired = new Headers(init.headers).get("Authorization") === "Bearer old";
      return Response.json({ data: {} }, { status: expired ? 401 : 200 });
    },
  });
  mock.timers.reset();
  mock.timers.enable({ apis: ["setTimeout"] });
});

/** A connection that only counts its attempts. `active` is false after a refusal (Socket.IO's rule). */
function connection(active: boolean) {
  const socket = Object.assign(new EventEmitter(), {
    active,
    connect: () => currentToken((data) => signIns.push((data as { token: string }).token)),
  });
  return { socket, stop: retryWhenRefused(socket as unknown as Socket) };
}
async function after(ms: number) {
  mock.timers.tick(ms);
  for (let i = 0; i < 20; i++) await new Promise((resolve) => setImmediate(resolve));
}

test("refused with an expired token: renews it and connects again at once", async () => {
  const { socket } = connection(false);
  socket.emit("connect_error");
  await after(0);
  assert.deepEqual(asked, ["/auth/me", "/auth/refresh-token", "/auth/me"]);
  assert.deepEqual(signIns, ["new"]);
});

test("refused again and again: the pauses grow, and start over after a success", async () => {
  const { socket } = connection(false);
  for (const pause of [0, 2000, 4000, 8000, 16000, 32000, 60000, 60000]) {
    socket.emit("connect_error");
    if (pause) await after(pause - 1);
    const before = signIns.length;
    await after(1);
    assert.equal(signIns.length, before + 1, `after ${pause} ms`);
  }
  socket.emit("connect");
  socket.emit("connect_error");
  const before = signIns.length;
  await after(0);
  assert.equal(signIns.length, before + 1);
});

test("without a network the client goes on by itself: nothing is asked", async () => {
  const { socket } = connection(true);
  socket.emit("connect_error");
  await after(60_000);
  assert.deepEqual([asked, signIns], [[], []]);
});

test("a closed page does not connect again", async () => {
  const { socket, stop } = connection(false);
  socket.emit("connect_error");
  mock.timers.tick(0); // the request before the attempt is on its way
  stop();
  await after(60_000);
  assert.deepEqual(signIns, []);
});
