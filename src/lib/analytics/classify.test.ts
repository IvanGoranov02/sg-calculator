import assert from "node:assert/strict";
import { test } from "node:test";

import { browserOf, cleanEvents, deviceOf, isBot, referrerHost, sectionOf, symbolOf } from "./classify";

test("paths map to site sections and stock symbols", () => {
  assert.equal(sectionOf("/stock/tsm"), "stock");
  assert.equal(sectionOf("/dcf-calculator?ticker=AAPL"), "dcf");
  assert.equal(sectionOf("/"), "home");
  assert.equal(sectionOf("/something"), "other");
  assert.equal(symbolOf("/stock/tsm"), "TSM");
  assert.equal(symbolOf("/stock/ASML.AS?x=1"), "ASML.AS");
  assert.equal(symbolOf("/portfolio"), null);
});

test("bots, devices, browsers, referrers", () => {
  assert.equal(isBot("Mozilla/5.0 (compatible; Googlebot/2.1)"), true);
  assert.equal(isBot(""), true);
  const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1";
  assert.equal(isBot(iphone), false);
  assert.equal(deviceOf(iphone), "mobile");
  assert.equal(browserOf(iphone), "Safari");
  assert.equal(browserOf("Mozilla/5.0 (Windows NT 10.0) Chrome/130.0 Safari/537.36 Edg/130.0"), "Edge");
  assert.equal(referrerHost("https://www.google.com/search?q=x", "site.com"), "google.com");
  assert.equal(referrerHost("https://site.com/stock/AAPL", "www.site.com"), null);
});

test("malformed, admin and oversized events are dropped; long stays are capped", () => {
  const out = cleanEvents([
    { kind: "view", path: "/stock/AAPL" },
    { kind: "view", path: "/admin/analytics" },
    { kind: "feature", path: "/x", name: "bad name!" },
    { kind: "feature", path: "/x", name: "watchlist.add", detail: { symbol: "AAPL", nested: { a: 1 } } },
    { kind: "leave", path: "/x", durationMs: 9e9 },
    { kind: "hack", path: "/x" },
  ]);
  assert.equal(out.length, 3);
  assert.deepEqual(out[1]!.detail, { symbol: "AAPL" });
  assert.equal(out[2]!.durationMs, 2 * 3_600_000);
  assert.deepEqual(cleanEvents("nope"), []);
});
