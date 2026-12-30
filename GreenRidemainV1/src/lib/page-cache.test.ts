import { test } from "node:test";
import assert from "node:assert/strict";
import { withCdnCache } from "./page-cache.ts";

const HEADER = "Vercel-CDN-Cache-Control";
const page = (init: ResponseInit = {}) =>
  new Response("<html></html>", {
    ...init,
    headers: { "content-type": "text/html; charset=utf-8", ...init.headers },
  });
const get = new Request("https://example.test/student/login");

test("a normal page may be kept by the CDN and keeps its body", async () => {
  const res = withCdnCache(get, page());
  assert.match(res.headers.get(HEADER) ?? "", /max-age=3600/);
  assert.equal(await res.text(), "<html></html>");
});

test("errors, redirects, cookies, other content and non-GET are never cached", () => {
  const refused = [
    withCdnCache(get, page({ status: 404 })),
    withCdnCache(get, page({ status: 500 })),
    withCdnCache(get, page({ status: 307, headers: { location: "/login" } })),
    withCdnCache(get, page({ headers: { "set-cookie": "a=b" } })),
    withCdnCache(get, Response.json({ ok: true })),
    withCdnCache(new Request(get.url, { method: "POST" }), page()),
  ];
  for (const res of refused) assert.equal(res.headers.get(HEADER), null);
});
