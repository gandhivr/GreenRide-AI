/**
 * Chooses the API base URL for the current page. Pure (no window access) so it can be unit-tested
 * with `node --test`; `ride-api.ts` passes in the build-time variables and the page's host.
 *
 * Rules, in order:
 *  1. Native shell + loopback VITE_API_URL + VITE_NATIVE_API_URL set -> VITE_NATIVE_API_URL.
 *  2. VITE_API_URL set and either not loopback, or the page itself is on loopback -> VITE_API_URL.
 *     (Production: an https VITE_API_URL always lands here, unchanged. Native app on the
 *     adb-reversed dev server: `localhost` on the phone is forwarded to the laptop.)
 *  3. Loopback VITE_API_URL on a page served from a private-LAN address -> the same URL with the
 *     page's host swapped in (port and path kept), so a phone reaches the laptop, not itself.
 *  4. Otherwise the earlier fallbacks, unchanged.
 */
export interface ApiBaseInput {
  /** VITE_API_URL as built into the bundle. */
  rawApiUrl?: string;
  /** VITE_NATIVE_API_URL as built into the bundle. */
  nativeApiUrl?: string;
  /** True inside the Capacitor native shell. */
  isNative: boolean;
  /** `window.location.hostname`; undefined when there is no window (server-side render). */
  pageHost?: string;
}

const LOOPBACK_API_URL = /^https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?(?:\/|$)/i;
const LOOPBACK_URL_HOST = /^(https?:\/\/)(?:localhost|127\.0\.0\.1|\[::1\])/i;

const trimTrailingSlashes = (value: string | undefined): string | undefined =>
  value?.trim().replace(/\/+$/, "") || undefined;

export function isLoopbackHost(host: string): boolean {
  const h = host.toLowerCase();
  return h === "localhost" || h === "127.0.0.1" || h === "::1" || h === "[::1]";
}

/** 10/8, 172.16/12 and 192.168/16 (dotted IPv4 only; names are never treated as private). */
export function isPrivateLanIPv4(host: string): boolean {
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!match) return false;
  const octets = match.slice(1).map(Number);
  if (octets.some((o) => o > 255)) return false;
  const [a, b] = octets;
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

export function resolveApiBase(input: ApiBaseInput): string {
  const raw = trimTrailingSlashes(input.rawApiUrl);
  const nativeUrl = trimTrailingSlashes(input.nativeApiUrl);
  const { isNative, pageHost } = input;
  const rawIsLoopback = raw ? LOOPBACK_API_URL.test(raw) : false;

  // 1. Packaged native app built against a loopback API, with an explicit native override.
  if (raw && rawIsLoopback && isNative && nativeUrl) return nativeUrl;

  // 2. A real API host, or a loopback API seen from a loopback page.
  if (raw && (!rawIsLoopback || (pageHost !== undefined && isLoopbackHost(pageHost)))) return raw;

  // 3. Loopback API seen from a private-LAN page: point at the machine that served the page.
  if (raw && rawIsLoopback && pageHost && isPrivateLanIPv4(pageHost)) {
    return raw.replace(LOOPBACK_URL_HOST, `$1${pageHost}`);
  }

  // 4. Earlier behaviour, unchanged.
  // Inside the native shell `localhost` is the phone itself, so a loopback URL baked at
  // build time would send every request to the device instead of the API host.
  if (raw && !(isNative && rawIsLoopback)) return raw;

  if (pageHost !== undefined) {
    const host = pageHost;
    // When loaded via localhost (e.g. local browser or USB reverse proxy on physical device)
    if (host === "localhost" || host === "127.0.0.1") {
      return "http://localhost:5000/api";
    }
    // When loaded on mobile via Wi-Fi IP or emulator host (e.g. 192.168.x.x, 10.0.2.2)
    if (host && !host.includes("vercel.app")) {
      return `http://${host}:5000/api`;
    }
    if (isNative) {
      return nativeUrl || "https://greenride-ai.onrender.com/api";
    }
  }

  return "http://localhost:5000/api";
}
