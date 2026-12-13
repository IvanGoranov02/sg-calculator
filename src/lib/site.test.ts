import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

import { CANONICAL_SITE_ORIGIN, canonicalSiteOrigin, googleSiteVerification, wwwApexRedirect } from "./site";

const previous = process.env.NEXT_PUBLIC_SITE_URL;

afterEach(() => {
  if (previous === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
  else process.env.NEXT_PUBLIC_SITE_URL = previous;
});

test("canonical origin defaults to vrozex.com and ignores the old Vercel host", () => {
  delete process.env.NEXT_PUBLIC_SITE_URL;
  assert.equal(canonicalSiteOrigin(), CANONICAL_SITE_ORIGIN);

  process.env.NEXT_PUBLIC_SITE_URL = "https://sg-calculator-seven.vercel.app";
  assert.equal(canonicalSiteOrigin(), "https://vrozex.com");

  process.env.NEXT_PUBLIC_SITE_URL = "https://sg-calculator-seven.vercel.app/dashboard";
  assert.equal(canonicalSiteOrigin(), "https://vrozex.com");

  process.env.NEXT_PUBLIC_SITE_URL = "https://preview.example";
  assert.equal(canonicalSiteOrigin(), "https://preview.example");

  process.env.NEXT_PUBLIC_SITE_URL = "not a url";
  assert.equal(canonicalSiteOrigin(), "https://vrozex.com");
});

test("only www.vrozex.com redirects to the apex, and auth callbacks stay put", () => {
  const page = new URL("https://www.vrozex.com/stock/AAPL?tab=news");
  const redirected = wwwApexRedirect("www.vrozex.com", page);
  assert.equal(redirected?.toString(), "https://vrozex.com/stock/AAPL?tab=news");

  assert.equal(wwwApexRedirect("www.vrozex.com:443", page)?.hostname, "vrozex.com");
  assert.equal(wwwApexRedirect("vrozex.com", new URL("https://vrozex.com/dashboard")), null);
  assert.equal(
    wwwApexRedirect("sg-calculator-seven.vercel.app", new URL("https://sg-calculator-seven.vercel.app/dashboard")),
    null,
  );
  assert.equal(wwwApexRedirect("localhost:3000", new URL("http://localhost:3000/dashboard")), null);
  assert.equal(
    wwwApexRedirect("www.vrozex.com", new URL("https://www.vrozex.com/api/auth/callback/google?code=1")),
    null,
  );
});

test("google site verification is only the token from the env var", () => {
  const previousToken = process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION;
  try {
    delete process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION;
    assert.equal(googleSiteVerification(), undefined);

    process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION = "  abc_DEF-123  ";
    assert.equal(googleSiteVerification(), "abc_DEF-123");

    process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION =
      '<meta name="google-site-verification" content="token_value-1" />';
    assert.equal(googleSiteVerification(), "token_value-1");

    process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION = "not a token";
    assert.equal(googleSiteVerification(), undefined);

    process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION = "";
    assert.equal(googleSiteVerification(), undefined);
  } finally {
    if (previousToken === undefined) delete process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION;
    else process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION = previousToken;
  }
});
