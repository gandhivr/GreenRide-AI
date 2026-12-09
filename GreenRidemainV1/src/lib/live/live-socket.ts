/**
 * One Socket.IO connection per tab for live commute events (offers, request updates, session changes).
 * The `auth` callback reads the CURRENT access token on every (re)connect, so a reconnect after the
 * 15-minute token rotation signs in with the new token instead of failing (N51, for this socket).
 */
import { io, type Socket } from "socket.io-client";
import { API_BASE_URL } from "../ride-api";

let socket: Socket | null = null;
let holders = 0;

export function acquireLiveSocket(): Socket {
  if (!socket) {
    socket = io(API_BASE_URL.replace(/\/api\/?$/, ""), {
      auth: (cb: (data: object) => void) =>
        cb({ token: localStorage.getItem("accessToken") ?? "" }),
      transports: ["websocket", "polling"],
    });
  }
  holders += 1;
  return socket;
}

export function releaseLiveSocket(): void {
  holders = Math.max(0, holders - 1);
  if (holders === 0 && socket) {
    socket.disconnect();
    socket = null;
  }
}
