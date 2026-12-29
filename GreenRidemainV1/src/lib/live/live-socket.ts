/**
 * One Socket.IO connection per tab for live commute events (offers, request updates, session changes),
 * and the sign-in rules for the app's other live connections.
 */
import { io, type Socket } from "socket.io-client";
import { API_BASE_URL, apiRequest } from "../ride-api";

/**
 * For the `auth` option: reads the CURRENT access token on every (re)connect, so a reconnect after the
 * 15-minute token rotation signs in with the new token instead of failing (N56).
 */
export const currentToken = (cb: (data: object) => void) =>
  cb({ token: localStorage.getItem("accessToken") ?? "" });

/**
 * A refused sign-in (usually the token has just expired) is not repeated by the client itself. This does
 * it: at once after the first refusal, then with growing pauses. The request before each attempt renews
 * an expired token, because a page like the chat may send no other request for a long time.
 * Returns the clean-up for when the connection is closed.
 */
export function retryWhenRefused(socket: Socket): () => void {
  let retry: ReturnType<typeof setTimeout> | undefined;
  let closed = false;
  let pauseMs = 0;
  socket.on("connect", () => {
    pauseMs = 0;
  });
  socket.on("connect_error", () => {
    if (socket.active) return; // no connection: the client goes on trying by itself
    retry = setTimeout(async () => {
      await apiRequest("/auth/me").catch(() => undefined);
      if (!closed) socket.connect();
    }, pauseMs);
    pauseMs = Math.min(pauseMs * 2 || 2000, 60_000);
  });
  return () => {
    closed = true;
    clearTimeout(retry);
  };
}

let socket: Socket | null = null;
let stopRetry = () => {};
let holders = 0;

export function acquireLiveSocket(): Socket {
  if (!socket) {
    socket = io(API_BASE_URL.replace(/\/api\/?$/, ""), {
      auth: currentToken,
      transports: ["websocket", "polling"],
    });
    stopRetry = retryWhenRefused(socket);
  }
  holders += 1;
  return socket;
}

export function releaseLiveSocket(): void {
  holders = Math.max(0, holders - 1);
  if (holders === 0 && socket) {
    stopRetry();
    socket.disconnect();
    socket = null;
  }
}
