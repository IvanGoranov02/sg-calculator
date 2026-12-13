import assert from "node:assert/strict";
import { test } from "node:test";
import { NextRequest } from "next/server";

import { config, isVercelPlatformPath, proxy } from "./proxy";

test("Vercel analytics and speed insights paths skip the bot guard", () => {
  assert.equal(isVercelPlatformPath("/_vercel/insights/view"), true);
  assert.equal(isVercelPlatformPath("/_vercel/insights/script.js"), true);
  assert.equal(isVercelPlatformPath("/_vercel/speed-insights/vitals"), true);
  assert.equal(isVercelPlatformPath("/stock/AAPL"), false);
  assert.equal(isVercelPlatformPath("/_vercelish"), false);

  const beacon = proxy(
    new NextRequest("https://vrozex.com/_vercel/insights/view", {
      method: "POST",
      headers: { "user-agent": "" },
    }),
  );
  assert.equal(beacon.status, 200);

  const vitals = proxy(
    new NextRequest("https://vrozex.com/_vercel/speed-insights/vitals", {
      method: "POST",
      headers: { "user-agent": "" },
    }),
  );
  assert.equal(vitals.status, 200);

  const page = proxy(new NextRequest("https://vrozex.com/stock/AAPL", { headers: { "user-agent": "" } }));
  assert.equal(page.status, 403);
});

test("the proxy matcher does not run on the Vercel platform prefix", () => {
  const matcher = config.matcher[0];
  assert.match(matcher, /_vercel\//);
});
