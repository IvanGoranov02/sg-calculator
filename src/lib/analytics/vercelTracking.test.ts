import assert from "node:assert/strict";
import { test } from "node:test";

import { beforeSendAnalytics, beforeSendSpeedInsights, isPrivateFinancialPath, sanitizeTrackedUrl } from "./vercelTracking";

test("private portfolio and admin URLs are not tracked", () => {
  assert.equal(isPrivateFinancialPath("/portfolio"), true);
  assert.equal(isPrivateFinancialPath("/portfolio/"), true);
  assert.equal(isPrivateFinancialPath("/PORTFOLIO"), true);
  assert.equal(isPrivateFinancialPath("/watchlist"), true);
  assert.equal(isPrivateFinancialPath("/dashboard"), true);
  assert.equal(isPrivateFinancialPath("/login"), true);
  assert.equal(isPrivateFinancialPath("/admin/analytics"), true);
  assert.equal(isPrivateFinancialPath("/api/portfolio/holdings/123456"), true);
  assert.equal(isPrivateFinancialPath("/stock/AAPL"), false);
  assert.equal(isPrivateFinancialPath("/events"), false);

  assert.equal(sanitizeTrackedUrl("https://vrozex.com/portfolio?view=dividends"), null);
  assert.equal(sanitizeTrackedUrl("https://vrozex.com/admin/analytics?id=user-1"), null);
  assert.equal(sanitizeTrackedUrl("https://vrozex.com/api/portfolio/holdings/abc"), null);
  assert.equal(
    beforeSendAnalytics({ type: "pageview", url: "https://vrozex.com/portfolio?view=dividends" }),
    null,
  );
});

test("public URLs keep the host and path, and drop query, hash, and ids", () => {
  assert.equal(
    sanitizeTrackedUrl("https://preview.example/dcf-calculator?ticker=MSFT#assumptions"),
    "https://preview.example/dcf-calculator",
  );
  assert.equal(
    sanitizeTrackedUrl("https://vrozex.com/stock/BRK.B?tab=news"),
    "https://vrozex.com/stock/BRK.B",
  );
  assert.equal(
    sanitizeTrackedUrl("https://vrozex.com/superinvestors/warren-buffett?tab=activity&stock=AAPL"),
    "https://vrozex.com/superinvestors/warren-buffett",
  );
  assert.equal(
    sanitizeTrackedUrl("https://vrozex.com/reads/anthropic-ipo-s1"),
    "https://vrozex.com/reads/anthropic-ipo-s1",
  );
  assert.equal(
    sanitizeTrackedUrl("https://vrozex.com/reads/550e8400-e29b-41d4-a716-446655440000"),
    "https://vrozex.com/reads/:id",
  );
  assert.equal(
    sanitizeTrackedUrl("https://vrozex.com/reads/0123456789abcdef?x=1"),
    "https://vrozex.com/reads/:id",
  );
  assert.equal(sanitizeTrackedUrl("/compare?symbols=AAPL,MSFT"), "https://vrozex.com/compare");
  assert.equal(sanitizeTrackedUrl("javascript:alert(1)"), null);

  assert.equal(
    beforeSendAnalytics({ type: "pageview", url: "https://vrozex.com/login?callbackUrl=/portfolio" }),
    null,
  );
  assert.equal(
    beforeSendAnalytics({ type: "pageview", url: "https://vrozex.com/events?symbols=AAPL" })?.url,
    "https://vrozex.com/events",
  );
});

test("admin read editor URLs are not tracked", () => {
  assert.equal(isPrivateFinancialPath("/reads/new"), true);
  assert.equal(isPrivateFinancialPath("/reads/new/"), true);
  assert.equal(isPrivateFinancialPath("/READS/NEW"), true);
  assert.equal(isPrivateFinancialPath("/reads/unpublished-draft/edit"), true);
  assert.equal(isPrivateFinancialPath("/reads/Unpublished-Draft/EDIT/"), true);
  assert.equal(isPrivateFinancialPath("/reads/newer-story"), false);
  assert.equal(isPrivateFinancialPath("/reads/anthropic-ipo-s1"), false);

  assert.equal(sanitizeTrackedUrl("https://vrozex.com/reads/new?callbackUrl=/dashboard"), null);
  assert.equal(sanitizeTrackedUrl("https://vrozex.com/reads/secret-draft/edit"), null);
  assert.equal(sanitizeTrackedUrl("https://vrozex.com/reads/secret-draft/edit?preview=1#top"), null);
  assert.equal(beforeSendAnalytics({ type: "pageview", url: "https://vrozex.com/reads/new" }), null);
  assert.equal(beforeSendAnalytics({ type: "pageview", url: "https://vrozex.com/reads/secret-draft/edit" }), null);
  assert.equal(
    beforeSendSpeedInsights({
      type: "vital",
      url: "https://vrozex.com/reads/secret-draft/edit",
      route: "/reads/[slug]/edit",
    }),
    null,
  );
  assert.equal(
    beforeSendSpeedInsights({
      type: "vital",
      url: "https://vrozex.com/reads/new",
      route: "/reads/new",
    }),
    null,
  );
  assert.equal(
    beforeSendSpeedInsights({
      type: "vital",
      url: "https://vrozex.com/reads/secret-draft",
      route: "/reads/[slug]/edit",
    }),
    null,
  );
  assert.deepEqual(
    beforeSendSpeedInsights({
      type: "vital",
      url: "https://vrozex.com/reads/anthropic-ipo-s1",
      route: "/reads/[slug]",
    }),
    { type: "vital", url: "https://vrozex.com/reads/anthropic-ipo-s1", route: "/reads/[slug]" },
  );
});

test("speed insights drops private routes and strips the measured URL", () => {
  assert.equal(
    beforeSendSpeedInsights({
      type: "vital",
      url: "https://vrozex.com/portfolio?view=holdings",
      route: "/portfolio",
    }),
    null,
  );
  assert.deepEqual(
    beforeSendSpeedInsights({
      type: "vital",
      url: "https://vrozex.com/stock/AAPL?tab=news",
      route: "/stock/[ticker]",
    }),
    { type: "vital", url: "https://vrozex.com/stock/AAPL", route: "/stock/[ticker]" },
  );
  assert.equal(
    beforeSendSpeedInsights({
      type: "vital",
      url: "https://vrozex.com/dashboard",
      route: "/admin/analytics?id=1",
    }),
    null,
  );
});
