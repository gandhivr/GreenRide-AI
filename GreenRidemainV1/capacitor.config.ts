import type { CapacitorConfig } from "@capacitor/cli";

// Loads the live Vercel deployment in the native shell, so the app talks to the production
// Render API and web updates ship without rebuilding the APK.
const DEPLOYED_SITE = "https://greenride-ai.vercel.app";

const REFUSAL = "CAP_SERVER_URL must be a loopback, emulator or private-LAN URL";

type ServerConfig = { androidScheme: string; cleartext: boolean; url: string };

function isAllowedDevHost(host: string): boolean {
  if (host === "localhost" || host === "127.0.0.1" || host === "10.0.2.2") return true;
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!match) return false;
  const octets = match.slice(1).map(Number);
  if (octets.some((o) => o > 255)) return false;
  const [a, b] = octets;
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

/**
 * Debug-only device target. `CAP_SERVER_URL` (read when `npx cap sync android` runs) points the
 * native shell at a dev server: `http(s)://<host>:<port>` on loopback (with `adb reverse`), the
 * emulator's 10.0.2.2, or a private-LAN IPv4 address. Anything else is refused. Unset keeps the
 * deployed https site.
 *
 * `cleartext` stays false always: with it on, the Capacitor CLI writes usesCleartextTraffic="true"
 * into a generated manifest that release builds share. Plain http to a dev server is allowed only
 * by the debug source set's network_security_config.xml, and the release build refuses a synced
 * config that is not a public https URL (android/app/build.gradle).
 */
export function resolveServer(env: Record<string, string | undefined>): ServerConfig {
  const raw = env.CAP_SERVER_URL?.trim();
  if (!raw) return { androidScheme: "https", cleartext: false, url: DEPLOYED_SITE };

  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(`${REFUSAL} (got "${raw}")`);
  }
  const explicitPort = /^https?:\/\/[^/:@]+:\d+\/?$/i.test(raw);
  if (
    (url.protocol !== "http:" && url.protocol !== "https:") ||
    !explicitPort ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== "/" ||
    !isAllowedDevHost(url.hostname)
  ) {
    throw new Error(`${REFUSAL}, with an explicit port, e.g. http://localhost:8085 (got "${raw}")`);
  }
  return { androidScheme: "https", cleartext: false, url: `${url.protocol}//${url.host}` };
}

const config: CapacitorConfig = {
  appId: "com.greenride.ai",
  appName: "GreenRide AI",
  webDir: ".output/public",
  server: resolveServer(process.env),
  plugins: {
    CapacitorCookies: {
      enabled: true,
    },
    CapacitorHttp: {
      enabled: true,
    },
  },
};

export default config;
