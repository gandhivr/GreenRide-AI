/**
 * Lets Vercel's CDN keep a copy of each page near the user.
 *
 * Pages are rendered without any user data (the sign-in lives in the browser's localStorage), so
 * everyone gets the same HTML. Without this header every app launch went from India to the US server
 * and back: 0.4 s, or 1.3 s when that server was idle. Only Vercel reads this header; browsers still
 * revalidate. A new deployment starts with an empty cache.
 *
 * If a page ever renders something user-specific on the server, it must set a cookie or opt out here.
 */
export function withCdnCache(request: Request, response: Response): Response {
  const isPage = (response.headers.get("content-type") ?? "").includes("text/html");
  if (request.method !== "GET" || response.status !== 200 || !isPage) return response;
  if (response.headers.has("set-cookie")) return response;

  const headers = new Headers(response.headers);
  headers.set("Vercel-CDN-Cache-Control", "max-age=3600, stale-while-revalidate=86400");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
