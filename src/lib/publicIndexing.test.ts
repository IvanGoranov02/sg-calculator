import assert from "node:assert/strict";
import { test } from "node:test";

import robots from "@/app/robots";
import { SEED_READS } from "@/data/seedReads";
import {
  PRIVATE_PATHS,
  publicSitemapEntries,
  publicSitemapPaths,
  sitemapFromPublishedReads,
  type SitemapRead,
} from "@/lib/indexing";
import { SUPER_INVESTORS } from "@/lib/superinvestors/investors";

test("sitemap lists public pages on the canonical origin", () => {
  const previous = process.env.NEXT_PUBLIC_SITE_URL;
  delete process.env.NEXT_PUBLIC_SITE_URL;
  try {
    const paths = publicSitemapPaths();
    for (const hub of ["/about", "/stock", "/compare", "/dcf-calculator", "/dividend-calculator", "/events", "/superinvestors", "/reads"]) {
      assert.ok(paths.includes(hub), hub);
    }
    for (const investor of SUPER_INVESTORS) {
      assert.ok(paths.includes(`/superinvestors/${investor.slug}`));
    }
    for (const read of SEED_READS) {
      assert.equal(paths.includes(`/reads/${read.slug}`), false, read.slug);
    }
    assert.equal(paths[0], "/");
    for (const hidden of ["/dashboard", "/watchlist", "/portfolio", "/login", "/calendar", "/stock-analysis"]) {
      assert.equal(paths.includes(hidden), false, hidden);
    }
    assert.equal(paths.some((path) => path.startsWith("/admin") || path.startsWith("/api")), false);
    assert.equal(new Set(paths).size, paths.length);

    const entries = publicSitemapEntries([]);
    const urls = entries.map((entry) => entry.url);
    assert.ok(urls.includes("https://vrozex.com"));
    assert.equal(urls.includes("https://vrozex.com/"), false);
    assert.ok(urls.includes("https://vrozex.com/about"));
    assert.ok(urls.includes("https://vrozex.com/stock"));
    assert.ok(urls.includes("https://vrozex.com/reads"));
    assert.ok(urls.includes("https://vrozex.com/terms"));
    assert.ok(urls.includes("https://vrozex.com/privacy"));
    assert.ok(urls.includes("https://vrozex.com/cookies"));
    assert.ok(urls.includes("https://vrozex.com/disclaimer"));
    assert.equal(urls.includes("https://vrozex.com/account"), false);
    const terms = entries.find((entry) => entry.url.endsWith("/terms"));
    assert.ok(terms?.lastModified instanceof Date);
    assert.ok(urls.includes("https://vrozex.com/superinvestors/warren-buffett"));
    for (const read of SEED_READS) {
      assert.equal(urls.includes(`https://vrozex.com/reads/${read.slug}`), false, read.slug);
    }
    assert.equal(urls.some((url) => url.includes("/dashboard") || url.includes("/watchlist") || url.includes("/portfolio") || url.includes("/login")), false);
    assert.equal(urls.some((url) => url.includes("?") || url.includes("sg-calculator")), false);
    const home = entries.find((entry) => entry.url === "https://vrozex.com");
    assert.equal(home?.priority, 1);
    const stock = entries.find((entry) => entry.url.endsWith("/stock"));
    assert.equal(stock?.priority, 1);
    assert.equal(stock != null && "lastModified" in stock, false);
  } finally {
    if (previous === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
    else process.env.NEXT_PUBLIC_SITE_URL = previous;
  }
});

test("sitemap lists published reads and omits drafts and deleted articles", async () => {
  const previous = process.env.NEXT_PUBLIC_SITE_URL;
  delete process.env.NEXT_PUBLIC_SITE_URL;
  const originalError = console.error;
  const logged: unknown[][] = [];
  console.error = (...args: unknown[]) => {
    logged.push(args);
  };
  try {
    const seed = SEED_READS[0];
    assert.ok(seed);
    const published: SitemapRead = {
      slug: "admin-note",
      status: "published",
      updatedAt: "2026-11-02T12:00:00.000Z",
      publishedAt: "2026-10-01T08:00:00.000Z",
    };
    const publishedWithoutDates: SitemapRead = {
      slug: "no-dates",
      status: "published",
      updatedAt: null,
      publishedAt: null,
    };
    const publishedAtOnly: SitemapRead = {
      slug: "published-at-only",
      status: "published",
      updatedAt: "not-a-date",
      publishedAt: "2026-09-15T00:00:00.000Z",
    };
    const unpublishedSeed: SitemapRead = {
      slug: seed.slug,
      status: "draft",
      updatedAt: "2026-12-01T00:00:00.000Z",
      publishedAt: "2026-08-01T00:00:00.000Z",
    };
    const editorSlug: SitemapRead = {
      slug: "secret/edit",
      status: "published",
      updatedAt: "2026-12-02T00:00:00.000Z",
      publishedAt: "2026-12-02T00:00:00.000Z",
    };

    const entries = await sitemapFromPublishedReads(async () => [
      published,
      unpublishedSeed,
      publishedWithoutDates,
      publishedAtOnly,
      published,
      editorSlug,
    ]);
    const urls = entries.map((entry) => entry.url);

    assert.ok(urls.includes("https://vrozex.com/reads/admin-note"));
    assert.ok(urls.includes("https://vrozex.com/reads/no-dates"));
    assert.ok(urls.includes("https://vrozex.com/reads/published-at-only"));
    assert.equal(urls.includes(`https://vrozex.com/reads/${seed.slug}`), false);
    assert.equal(urls.includes("https://vrozex.com/reads/secret/edit"), false);
    assert.equal(urls.filter((url) => url.endsWith("/reads/admin-note")).length, 1);
    assert.deepEqual(
      urls.filter((url) => url.includes("/reads/") && url !== "https://vrozex.com/reads"),
      [
        "https://vrozex.com/reads/admin-note",
        "https://vrozex.com/reads/no-dates",
        "https://vrozex.com/reads/published-at-only",
      ],
    );

    const admin = entries.find((entry) => entry.url.endsWith("/reads/admin-note"));
    assert.ok(admin);
    assert.ok(admin.lastModified instanceof Date);
    if (!(admin.lastModified instanceof Date)) assert.fail("lastModified");
    assert.equal(admin.lastModified.toISOString(), "2026-11-02T12:00:00.000Z");
    assert.equal(admin.changeFrequency, "weekly");
    assert.equal(admin.priority, 0.7);

    const noDates = entries.find((entry) => entry.url.endsWith("/reads/no-dates"));
    assert.equal(noDates != null && "lastModified" in noDates, false);

    const dated = entries.find((entry) => entry.url.endsWith("/reads/published-at-only"));
    assert.ok(dated);
    if (!(dated.lastModified instanceof Date)) assert.fail("lastModified");
    assert.equal(dated.lastModified.toISOString(), "2026-09-15T00:00:00.000Z");

    const stock = entries.find((entry) => entry.url.endsWith("/stock"));
    assert.equal(stock?.priority, 1);
    assert.equal(stock != null && "lastModified" in stock, false);
    assert.ok(urls.includes("https://vrozex.com/superinvestors/warren-buffett"));
    assert.equal(urls.includes("https://vrozex.com/reads"), true);
    assert.equal(
      urls.some((url) => url.includes("/dashboard") || url.includes("/login") || url.includes("/reads/new") || url.endsWith("/edit")),
      false,
    );

    const seeded = await sitemapFromPublishedReads(async () => [
      {
        slug: seed.slug,
        status: "published",
        updatedAt: "2026-07-04T00:00:00.000Z",
        publishedAt: "2026-07-01T00:00:00.000Z",
      },
    ]);
    const seedEntry = seeded.find((entry) => entry.url === `https://vrozex.com/reads/${seed.slug}`);
    assert.ok(seedEntry);
    if (!(seedEntry.lastModified instanceof Date)) assert.fail("lastModified");
    assert.equal(seedEntry.lastModified.toISOString(), "2026-07-04T00:00:00.000Z");

    const fallback = await sitemapFromPublishedReads(async () => {
      throw new Error("db down");
    });
    const fallbackUrls = fallback.map((entry) => entry.url);
    assert.ok(fallbackUrls.includes("https://vrozex.com/stock"));
    assert.ok(fallbackUrls.includes("https://vrozex.com/reads"));
    assert.equal(fallbackUrls.some((url) => /\/reads\/[^/]+$/.test(new URL(url).pathname)), false);
    assert.ok(logged.some((args) => String(args[0]).includes("sitemap listReads failed")));
  } finally {
    console.error = originalError;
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
