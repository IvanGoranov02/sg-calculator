import assert from "node:assert/strict";
import { test } from "node:test";

import { checkRequest, type GuardInput } from "./botGuard";

const CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const base: GuardInput = { path: "/stock/AAPL", host: "site.test", userAgent: CHROME, secFetchSite: null, referer: null, origin: null, ip: "1.1.1.1", prefetch: false };

test("browsers get pages; scrapers and bare HTTP clients do not", () => {
  assert.equal(checkRequest(base).ok, true);
  assert.equal(checkRequest({ ...base, userAgent: "Mozilla/5.0 (compatible; Googlebot/2.1)" }).ok, true);
  assert.equal(checkRequest({ ...base, userAgent: "python-requests/2.31" }).ok, false);
  assert.equal(checkRequest({ ...base, userAgent: "Mozilla/5.0 (compatible; GPTBot/1.1)" }).ok, false);
  assert.equal(checkRequest({ ...base, userAgent: "" }).ok, false);
});

test("the API answers the site's own pages only; sign-in and the scheduler stay open", () => {
  const api = { ...base, path: "/api/stock-analysis" };
  assert.equal(checkRequest({ ...api, secFetchSite: "same-origin" }).ok, true);
  assert.equal(checkRequest({ ...api, referer: "https://site.test/stock/AAPL" }).ok, true);
  assert.equal(checkRequest({ ...api, secFetchSite: "cross-site", referer: "https://other.test/" }).ok, false);
  assert.equal(checkRequest(api).ok, false);
  assert.equal(checkRequest({ ...base, path: "/api/auth/callback/google", secFetchSite: "cross-site" }).ok, true);
  assert.equal(checkRequest({ ...base, path: "/api/cron/verified", userAgent: "vercel-cron/1.0" }).ok, true);
});

test("one address is slowed down after too many requests a minute", () => {
  const r = { ...base, ip: "9.9.9.9" };
  let blocked = 0;
  for (let i = 0; i < 300; i++) if (!checkRequest(r, 1_000).ok) blocked++;
  assert.equal(blocked, 60);
  assert.equal(checkRequest(r, 62_000).ok, true);
  // Link prefetches are not counted.
  assert.equal(checkRequest({ ...r, prefetch: true }, 1_000).ok, true);
});
