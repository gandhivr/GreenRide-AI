/**
 * D7 build guard. A production `vite build` must be given a real API: without VITE_API_URL the
 * deployed site silently falls back to http://localhost:5000/api and every request fails on the
 * visitor's own machine. Pure (no Vite imports) so it runs under `node --test`; wired into
 * vite.config.ts through a `configResolved` plugin.
 *
 * Only `command === "build"` with `mode === "production"` is checked. Dev servers, `vite preview`,
 * `build --mode development` and the demo mode never throw.
 */
export interface BuildEnvInput {
  command: string;
  mode: string;
  VITE_API_URL?: string;
}

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1", "0.0.0.0"]);

export function assertProductionApiUrl({ command, mode, VITE_API_URL }: BuildEnvInput): void {
  if (command !== "build" || mode !== "production") return;

  const value = VITE_API_URL?.trim();
  if (!value) {
    throw new Error(
      "VITE_API_URL is not set for this production build. Set it to the public https API URL " +
        "(e.g. https://<api-host>/api) in the hosting environment, or use `npm run build:dev` " +
        "for a local build.",
    );
  }

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`VITE_API_URL is not a valid URL for this production build: "${value}".`);
  }

  const host = url.hostname.toLowerCase();
  if (LOOPBACK_HOSTS.has(host) || /^127\./.test(host) || host.endsWith(".localhost")) {
    throw new Error(
      `VITE_API_URL points at a loopback address (${url.host}) in a production build; ` +
        "every visitor's browser would call its own machine.",
    );
  }
  if (url.protocol !== "https:") {
    throw new Error(
      `VITE_API_URL must use https in a production build (got ${url.protocol}//${url.host}).`,
    );
  }
}
