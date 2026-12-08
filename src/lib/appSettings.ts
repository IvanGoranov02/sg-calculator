import { decryptSecret, encryptSecret, isPortfolioEncryptionConfigured } from "@/lib/portfolioEncryption";
import { prisma } from "@/lib/prisma";

/**
 * Site settings an admin sets in the admin panel instead of the hosting dashboard (API keys).
 * Values are encrypted with the same key as broker credentials. Plain table created on first
 * use because the Vercel build does not push the Prisma schema.
 */

export const SETTING_ALPHA_VANTAGE_KEY = "alphaVantageApiKey";

const CACHE_MS = 5 * 60_000;

let ensured: Promise<void> | null = null;

function ensureTable(): Promise<void> {
  if (!ensured) {
    const run = (sql: string) => prisma.$executeRawUnsafe(sql);
    ensured = (async () => {
      const exists = await prisma.$queryRawUnsafe<{ ok: boolean }[]>(`SELECT (to_regclass('"AppSetting"') IS NOT NULL) AS ok`);
      if (exists[0]?.ok === true) return;
      await run(
        `CREATE TABLE IF NOT EXISTS "AppSetting" (
          "key" TEXT PRIMARY KEY,
          "value" TEXT NOT NULL,
          "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now()
        )`,
      );
      await run(`ALTER TABLE "AppSetting" ENABLE ROW LEVEL SECURITY`);
      // Same lock-down as prisma/lock-supabase-api.sql: only Prisma (postgres role) may touch it.
      await run(`REVOKE ALL ON TABLE "AppSetting" FROM anon, authenticated`).catch(() => 0);
    })().catch((e) => {
      ensured = null;
      throw e;
    });
  }
  return ensured;
}

const cache = new Map<string, { value: string | null; at: number }>();

/** A secret setting, decrypted; null when unset or unreadable. Cached for a few minutes. */
export async function readSecretSetting(key: string): Promise<string | null> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value;
  let value: string | null = null;
  try {
    await ensureTable();
    const rows = await prisma.$queryRawUnsafe<{ value: string }[]>(`SELECT "value" FROM "AppSetting" WHERE "key" = $1`, key);
    const stored = rows[0]?.value;
    value = stored ? decryptSecret(stored) : null;
  } catch (e) {
    console.warn(`[settings] could not read ${key}:`, e instanceof Error ? e.message : e);
    // Keep serving the last known value rather than switching the feature off on a hiccup.
    if (hit) return hit.value;
  }
  cache.set(key, { value, at: Date.now() });
  return value;
}

/** Stores (or with null, removes) a secret setting. */
export async function writeSecretSetting(key: string, value: string | null): Promise<void> {
  await ensureTable();
  if (value == null) {
    await prisma.$executeRawUnsafe(`DELETE FROM "AppSetting" WHERE "key" = $1`, key);
  } else {
    if (!isPortfolioEncryptionConfigured()) throw new Error("Encryption is not configured on the server.");
    await prisma.$executeRawUnsafe(
      `INSERT INTO "AppSetting" ("key", "value", "updatedAt") VALUES ($1, $2, now())
       ON CONFLICT ("key") DO UPDATE SET "value" = EXCLUDED."value", "updatedAt" = now()`,
      key,
      encryptSecret(value),
    );
  }
  cache.set(key, { value, at: Date.now() });
}

/** A plain (not secret) setting; null when unset. Cached for a minute. */
export async function readSetting(key: string): Promise<string | null> {
  const hit = cache.get(`plain:${key}`);
  if (hit && Date.now() - hit.at < 60_000) return hit.value;
  await ensureTable();
  const rows = await prisma.$queryRawUnsafe<{ value: string }[]>(`SELECT "value" FROM "AppSetting" WHERE "key" = $1`, key);
  const value = rows[0]?.value ?? null;
  cache.set(`plain:${key}`, { value, at: Date.now() });
  return value;
}

/** Stores (or with null, removes) a plain setting. */
export async function writeSetting(key: string, value: string | null): Promise<void> {
  await ensureTable();
  if (value == null) {
    await prisma.$executeRawUnsafe(`DELETE FROM "AppSetting" WHERE "key" = $1`, key);
  } else {
    await prisma.$executeRawUnsafe(
      `INSERT INTO "AppSetting" ("key", "value", "updatedAt") VALUES ($1, $2, now())
       ON CONFLICT ("key") DO UPDATE SET "value" = EXCLUDED."value", "updatedAt" = now()`,
      key,
      value,
    );
  }
  cache.set(`plain:${key}`, { value, at: Date.now() });
}
