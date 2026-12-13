import assert from "node:assert/strict";
import { test } from "node:test";

import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { SEED_READS } from "@/data/seedReads";
import { PRIVATE_PATHS, publicSitemapPaths } from "@/lib/indexing";
import { SUPER_INVESTORS } from "@/lib/superinvestors/investors";

test("sitemap lists public pages on the canonical origin", () => {
  const previous = process.env.NEXT_PUBLIC_SITE_URL;
  delete process.env.NEXT_PUBLIC_SITE_URL;
  try {
    const paths = publicSitemapPaths();
    for (const hub of ["/stock", "/compare", "/dcf-calculator", "/dividend-calculator", "/events", "/superinvestors", "/reads"]) {
      assert.ok(paths.includes(hub), hub);
    }
    for (const investor of SUPER_INVESTORS) {
      assert.ok(paths.includes(`/superinvestors/${investor.slug}`));
    }
    for (const read of SEED_READS) {
      assert.ok(paths.includes(`/reads/${read.slug}`));
    }
    for (const hidden of ["/", "/dashboard", "/watchlist", "/portfolio", "/login", "/calendar", "/stock-analysis"]) {
      assert.equal(paths.includes(hidden), false, hidden);
    }
    assert.equal(paths.some((path) => path.startsWith("/admin") || path.startsWith("/api")), false);
    assert.equal(new Set(paths).size, paths.length);

    const urls = sitemap().map((entry) => entry.url);
    assert.ok(urls.includes("https://vrozex.com/stock"));
    assert.ok(urls.includes("https://vrozex.com/superinvestors/warren-buffett"));
    assert.equal(urls.some((url) => url.includes("/dashboard") || url.includes("/watchlist") || url.includes("/portfolio") || url.includes("/login")), false);
    assert.equal(urls.some((url) => url.includes("?") || url.includes("sg-calculator")), false);
    assert.equal(sitemap().find((entry) => entry.url.endsWith("/stock"))?.priority, 1);
  } finally {
    if (previous === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
    else process.env.NEXT_PUBLIC_SITE_URL = previous;
  }
});

test("robots lets Google index public pages and names the sitemap", () => {
  const previous = process.env.NEXT_PUBLIC_SITE_URL;
  delete process.env.NEXT_PUBLIC_SITE_URL;
  try {
    const body = robots();
    assert.equal(body.sitemap, "https://vrozex.com/sitemap.xml");
    const rules = Array.isArray(body.rules) ? body.rules : [body.rules];
    const everyone = rules.find((rule) => rule.userAgent === "*");
    assert.ok(everyone);
    assert.equal(everyone.allow, "/");
    const disallow = [everyone.disallow].flat().filter((path) => path != null);
    for (const path of PRIVATE_PATHS) assert.ok(disallow.includes(path), path);
    assert.equal(disallow.includes("/stock"), false);
    assert.equal(disallow.includes("/events"), false);

    const named = rules
      .filter((rule) => rule.userAgent !== "*")
      .flatMap((rule) => [rule.userAgent].flat());
    assert.ok(named.includes("GPTBot"));
    assert.equal(named.includes("Googlebot"), false);
  } finally {
    if (previous === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
    else process.env.NEXT_PUBLIC_SITE_URL = previous;
  }
});
