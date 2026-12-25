# vrozex

Next.js stock analysis UI. Fundamentals come from **SEC EDGAR XBRL** (as-reported filings, free, no API key) for all SEC filers — US companies plus foreign issuers with US listings/ADRs. Quotes, price history, and fundamentals gap-filling come from [yahoo-finance2](https://github.com/gadicc/yahoo-finance2); **Gemini** is only a fallback for symbols not covered by EDGAR (e.g. Europe-only listings).

### Data sources & precedence

1. **Financial Modeling Prep** (optional, recommended) — professionally normalized statements built from official filings. Enabled when **FMP_API_KEY** is set (free tier at financialmodelingprep.com). Removes the raw-XBRL edge cases (tag switches, YTD differencing, multi-class EPS, debt derivation).
2. **SEC EDGAR** (`data.sec.gov` companyfacts) — as-reported fallback when FMP is not configured or doesn't cover the symbol.
3. **Yahoo Finance** — live quotes, OHLCV history, investor metrics; fills whatever the curated source lacks.
4. **Gemini** (`GEMINI_API_KEY`) — asked once per new company that FMP and SEC do not cover, only for periods older than Yahoo reports, and labelled as AI data on the page. Gap-filling and the AI analysis are switched off in `src/lib/geminiClient.ts`.

Set **SEC_EDGAR_USER_AGENT** (e.g. `MyApp (you@example.com)`) — the SEC fair-access policy expects a contact in the User-Agent.

## Setup

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Data is fetched on the **server** (App Router); optional `.env` is only for future features (see `.env.example`).

### Production domain

The canonical site is [https://vrozex.com](https://vrozex.com). Public contact is [contact@vrozex.com](mailto:contact@vrozex.com). `www.vrozex.com` redirects there (auth callbacks are left on the host the provider used). `sg-calculator-seven.vercel.app` still serves the app. Metadata, the sitemap, and Open Graph URLs use `NEXT_PUBLIC_SITE_URL` when it is set to something other than that old host, and `https://vrozex.com` otherwise. Sign-in still follows `AUTH_URL` and the Google OAuth client, which are set outside this repo.

Google Search Console: set `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` to the HTML-tag token (the `content` value, or the whole meta tag). The root layout emits `<meta name="google-site-verification">` only when that value is a token. Leave it unset to emit nothing, then redeploy after changing it.

Web Analytics and Speed Insights use the Next.js components in the root layout. Dashboard, watchlist, portfolio, login, and admin URLs are dropped before they are sent, and other page URLs are sent without query strings. `/robots.txt` allows public pages, disallows signed-in routes (`/dashboard`, `/watchlist`, `/portfolio`, `/login`), `/api/`, and `/admin`, and points at `https://vrozex.com/sitemap.xml`. Those signed-in routes also send `noindex`. The sitemap lists the public homepage, tools, investor profiles, and reads. `/` is the public homepage (canonical `https://vrozex.com`). The app dashboard stays at `/dashboard`.

### Deploy on Vercel

1. Push this repo to GitHub (or GitLab / Bitbucket).
2. In [Vercel](https://vercel.com), **Add New Project** → import the repo. Framework: **Next.js** (auto-detected).
3. Use **Node.js 22.x** (matches `engines` in `package.json` and `yahoo-finance2`). In the project: **Settings → General → Node.js Version**.
4. Deploy. Set **DATABASE_URL**, **DIRECT_URL**, **AUTH_SECRET**, **AUTH_URL**, **AUTH_GOOGLE_ID**, and **AUTH_GOOGLE_SECRET** in the Vercel project (see `.env.example`). With **Supabase**, use the **pooler** URL for `DATABASE_URL` and the **non-pooling** (5432) URL for `DIRECT_URL`. If your host has only one URL, set both to the same value. After the first deploy, apply the DB schema: `npx prisma db push` (or `prisma migrate dev`) against that database.

   Preview and CI run `build:skip-db` (`prisma generate && next build`) so they never `db push`. Production (`VERCEL_ENV=production`) still runs `prisma db push` and `prisma/lock-supabase-api.sql` when `DATABASE_URL` is set.

### Admin panel

Set **ADMIN_EMAILS** (comma-separated Google sign-in emails). Sign in, then open **/admin/cache** to list and edit cached stock fundamentals (`StockAnalysisCache`). Same variable must be set on Vercel for production.

### Node version

`yahoo-finance2` v3 recommends **Node.js 22+**. Older versions may log a warning but often still work.

## Stack

Next.js (App Router), TypeScript, Tailwind, shadcn/ui, Recharts.
