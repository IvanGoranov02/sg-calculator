-- Additive columns for recording acceptance of the terms version.
-- This file was NOT applied to production by the change that added it.
--
-- Production builds run `prisma db push` (see scripts/vercel-build.mjs) only when
-- VERCEL_ENV=production. That push syncs prisma/schema.prisma, which now includes
-- these nullable columns, so the next production deploy adds them.
-- Apply this script yourself only if you want the columns before that deploy.
-- Do not invent a value for termsVersion; the app writes the version from src/config/legal.ts.

ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "termsAcceptedAt" TIMESTAMP(3);
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "termsVersion" TEXT;
