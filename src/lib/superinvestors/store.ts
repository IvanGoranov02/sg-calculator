import { prisma } from "@/lib/prisma";
import type { PortfolioPeriod, StoredFiling } from "@/lib/superinvestors/portfolio";
import type { Amendment, Position } from "@/lib/superinvestors/sec13f";

/**
 * Storage for followed investors.
 * - "InvestorFiling": every 13F filing read, once (holdings as filed, in USD). Filings that could
 *   not be read are kept with their reason so they are not fetched again on every run.
 * - "InvestorPeriod": the quarters built from them (amendments applied), with what changed
 *   since the quarter before; pages read only these.
 * - "CusipTicker": ticker for each security, shared by all investors.
 * - "InvestorState": when each investor was last checked and what is still waiting.
 */

let ensured: Promise<void> | null = null;

function ensureTables(): Promise<void> {
  if (!ensured) {
    const run = (sql: string) => prisma.$executeRawUnsafe(sql);
    ensured = (async () => {
      const exists = await prisma.$queryRawUnsafe<{ ok: boolean }[]>(
        `SELECT (to_regclass('"InvestorFiling"') IS NOT NULL AND to_regclass('"InvestorPeriod"') IS NOT NULL
          AND to_regclass('"CusipTicker"') IS NOT NULL AND to_regclass('"InvestorState"') IS NOT NULL) AS ok`,
      );
      if (exists[0]?.ok === true) return;
      await run(
        `CREATE TABLE IF NOT EXISTS "InvestorFiling" (
          "accession" TEXT PRIMARY KEY,
          "cik" TEXT NOT NULL,
          "form" TEXT NOT NULL,
          "period" TEXT NOT NULL,
          "filedAt" TEXT NOT NULL,
          "status" TEXT NOT NULL,
          "amendment" TEXT,
          "parser" INTEGER NOT NULL DEFAULT 1,
          "note" TEXT,
          "positions" JSONB NOT NULL DEFAULT '[]'::jsonb,
          "createdAt" TIMESTAMPTZ NOT NULL DEFAULT now()
        )`,
      );
      await run(`CREATE INDEX IF NOT EXISTS "InvestorFiling_cik_period_idx" ON "InvestorFiling" ("cik","period")`);
      await run(
        `CREATE TABLE IF NOT EXISTS "InvestorPeriod" (
          "slug" TEXT NOT NULL,
          "period" TEXT NOT NULL,
          "cik" TEXT NOT NULL,
          "filedAt" TEXT NOT NULL,
          "amendedAt" TEXT,
          "accessions" JSONB NOT NULL DEFAULT '[]'::jsonb,
          "total" DOUBLE PRECISION NOT NULL,
          "positions" INTEGER NOT NULL,
          "holdings" JSONB NOT NULL,
          "previous" TEXT,
          "changes" JSONB NOT NULL,
          "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
          PRIMARY KEY ("slug","period")
        )`,
      );
      await run(
        `CREATE TABLE IF NOT EXISTS "CusipTicker" (
          "cusip" TEXT PRIMARY KEY,
          "ticker" TEXT,
          "name" TEXT,
          "checkedAt" TIMESTAMPTZ NOT NULL DEFAULT now()
        )`,
      );
      await run(
        `CREATE TABLE IF NOT EXISTS "InvestorState" (
          "slug" TEXT PRIMARY KEY,
          "checkedAt" TIMESTAMPTZ,
          "waiting" INTEGER NOT NULL DEFAULT 0,
          "failed" INTEGER NOT NULL DEFAULT 0,
          "note" TEXT
        )`,
      );
      for (const table of ["InvestorFiling", "InvestorPeriod", "CusipTicker", "InvestorState"]) {
        await run(`ALTER TABLE "${table}" ENABLE ROW LEVEL SECURITY`);
        // Same lock-down as prisma/lock-supabase-api.sql: only Prisma (postgres role) may touch it.
        await run(`REVOKE ALL ON TABLE "${table}" FROM anon, authenticated`).catch(() => 0);
      }
    })().catch((e) => {
      ensured = null;
      throw e;
    });
  }
  return ensured;
}

export type FilingMark = { accession: string; status: "ok" | "failed"; parser: number };

export async function knownFilings(): Promise<Map<string, FilingMark>> {
  await ensureTables();
  const rows = await prisma.$queryRawUnsafe<FilingMark[]>(`SELECT "accession","status","parser" FROM "InvestorFiling"`);
  return new Map(rows.map((r) => [r.accession, r]));
}

export type NewFiling = {
  accession: string;
  cik: string;
  form: string;
  period: string;
  filedAt: string;
  status: "ok" | "failed";
  amendment: Amendment;
  parser: number;
  note: string | null;
  positions: Position[];
};

export async function saveFiling(f: NewFiling): Promise<void> {
  await ensureTables();
  await prisma.$executeRawUnsafe(
    `INSERT INTO "InvestorFiling" ("accession","cik","form","period","filedAt","status","amendment","parser","note","positions")
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb)
     ON CONFLICT ("accession") DO UPDATE SET "status" = EXCLUDED."status", "amendment" = EXCLUDED."amendment",
       "parser" = EXCLUDED."parser", "note" = EXCLUDED."note", "positions" = EXCLUDED."positions"`,
    f.accession,
    f.cik,
    f.form,
    f.period,
    f.filedAt,
    f.status,
    f.amendment,
    f.parser,
    f.note,
    JSON.stringify(f.positions),
  );
}

export async function readFilings(ciks: string[]): Promise<StoredFiling[]> {
  await ensureTables();
  return prisma.$queryRawUnsafe<StoredFiling[]>(
    `SELECT "accession","cik","form","period","filedAt","amendment","positions" FROM "InvestorFiling"
     WHERE "cik" = ANY($1::text[]) AND "status" = 'ok'`,
    ciks,
  );
}

/** Replaces an investor's quarters with a fresh build. */
export async function writePortfolio(slug: string, periods: PortfolioPeriod[]): Promise<void> {
  await ensureTables();
  const rows = periods.map((p) => ({
    period: p.period,
    cik: p.cik,
    filedAt: p.filedAt,
    amendedAt: p.amendedAt,
    accessions: p.accessions,
    total: p.total,
    positions: p.holdings.length,
    holdings: p.holdings,
    previous: p.previous,
    changes: p.changes,
  }));
  await prisma.$transaction([
    prisma.$executeRawUnsafe(`DELETE FROM "InvestorPeriod" WHERE "slug" = $1`, slug),
    prisma.$executeRawUnsafe(
      `INSERT INTO "InvestorPeriod" ("slug","period","cik","filedAt","amendedAt","accessions","total","positions","holdings","previous","changes")
       SELECT $1, x."period", x."cik", x."filedAt", x."amendedAt", x."accessions", x."total", x."positions", x."holdings", x."previous", x."changes"
       FROM jsonb_to_recordset($2::jsonb) AS x("period" text, "cik" text, "filedAt" text, "amendedAt" text, "accessions" jsonb,
         "total" double precision, "positions" integer, "holdings" jsonb, "previous" text, "changes" jsonb)`,
      slug,
      JSON.stringify(rows),
    ),
  ]);
}

/**
 * Drops the quarters and collection state of investors no longer followed. Their filings stay
 * stored (keyed by filer), so following them again needs no new downloads.
 */
export async function removeUnfollowed(slugs: string[]): Promise<number> {
  await ensureTables();
  if (!slugs.length) return 0;
  const [periods] = await prisma.$transaction([
    prisma.$executeRawUnsafe(`DELETE FROM "InvestorPeriod" WHERE NOT ("slug" = ANY($1::text[]))`, slugs),
    prisma.$executeRawUnsafe(`DELETE FROM "InvestorState" WHERE NOT ("slug" = ANY($1::text[]))`, slugs),
  ]);
  return periods;
}

export async function saveState(slug: string, waiting: number, failed: number, note: string | null): Promise<void> {
  await ensureTables();
  await prisma.$executeRawUnsafe(
    `INSERT INTO "InvestorState" ("slug","checkedAt","waiting","failed","note") VALUES ($1, now(), $2, $3, $4)
     ON CONFLICT ("slug") DO UPDATE SET "checkedAt" = now(), "waiting" = EXCLUDED."waiting", "failed" = EXCLUDED."failed", "note" = EXCLUDED."note"`,
    slug,
    waiting,
    failed,
    note,
  );
}

export type InvestorStateRow = { slug: string; checkedAt: Date | null; waiting: number; failed: number; note: string | null };

export async function readStates(): Promise<InvestorStateRow[]> {
  await ensureTables();
  return prisma.$queryRawUnsafe<InvestorStateRow[]>(`SELECT "slug","checkedAt","waiting","failed","note" FROM "InvestorState"`);
}

/** CUSIPs held in stored quarters with no ticker looked up yet (or looked up long ago without one); newest quarters first. */
export async function cusipsToMap(limit: number): Promise<string[]> {
  await ensureTables();
  const rows = await prisma.$queryRawUnsafe<{ cusip: string }[]>(
    `SELECT h."c" AS cusip FROM "InvestorPeriod" p
       CROSS JOIN LATERAL jsonb_to_recordset(p."holdings") AS h("c" text)
       LEFT JOIN "CusipTicker" t ON t."cusip" = h."c"
     WHERE t."cusip" IS NULL OR (t."ticker" IS NULL AND t."checkedAt" < now() - interval '90 days')
     GROUP BY h."c" ORDER BY max(p."period") DESC LIMIT $1`,
    limit,
  );
  return rows.map((r) => r.cusip);
}

export async function saveTickers(map: Map<string, { ticker: string | null; name: string | null }>): Promise<void> {
  if (!map.size) return;
  await ensureTables();
  await prisma.$executeRawUnsafe(
    `INSERT INTO "CusipTicker" ("cusip","ticker","name","checkedAt")
     SELECT x."cusip", x."ticker", x."name", now() FROM jsonb_to_recordset($1::jsonb) AS x("cusip" text, "ticker" text, "name" text)
     ON CONFLICT ("cusip") DO UPDATE SET "ticker" = EXCLUDED."ticker", "name" = EXCLUDED."name", "checkedAt" = now()`,
    JSON.stringify([...map].map(([cusip, v]) => ({ cusip, ticker: v.ticker, name: v.name }))),
  );
}

export type TickerInfo = { ticker: string | null; name: string | null };

export async function readTickers(cusips: string[]): Promise<Record<string, TickerInfo>> {
  if (!cusips.length) return {};
  await ensureTables();
  const rows = await prisma.$queryRawUnsafe<{ cusip: string; ticker: string | null; name: string | null }[]>(
    `SELECT "cusip","ticker","name" FROM "CusipTicker" WHERE "cusip" = ANY($1::text[])`,
    [...new Set(cusips)],
  );
  return Object.fromEntries(rows.map((r) => [r.cusip, { ticker: r.ticker, name: r.name }]));
}

// ---------------------------------------------------------------- reads for pages

export type PeriodSummary = { period: string; filedAt: string; total: number; positions: number };

export type LatestRow = PeriodSummary & { slug: string; holdings: Position[]; changes: PortfolioPeriod["changes"]; quarters: number; firstPeriod: string };

/** Each investor's newest quarter, with how many quarters are stored. */
export async function readLatestAll(): Promise<LatestRow[]> {
  await ensureTables();
  return prisma.$queryRawUnsafe<LatestRow[]>(
    `SELECT DISTINCT ON (p."slug") p."slug", p."period", p."filedAt", p."total", p."positions", p."holdings", p."changes",
       c.quarters::int AS quarters, c.first AS "firstPeriod"
     FROM "InvestorPeriod" p
     JOIN (SELECT "slug", count(*) AS quarters, min("period") AS first FROM "InvestorPeriod" GROUP BY "slug") c ON c."slug" = p."slug"
     ORDER BY p."slug", p."period" DESC`,
  );
}

export async function readPeriodList(slug: string): Promise<PeriodSummary[]> {
  await ensureTables();
  return prisma.$queryRawUnsafe<PeriodSummary[]>(
    `SELECT "period","filedAt","total","positions" FROM "InvestorPeriod" WHERE "slug" = $1 ORDER BY "period" DESC`,
    slug,
  );
}

export type PeriodDetail = PeriodSummary & {
  cik: string;
  amendedAt: string | null;
  accessions: string[];
  holdings: Position[];
  previous: string | null;
  changes: PortfolioPeriod["changes"];
};

export async function readPeriod(slug: string, period: string): Promise<PeriodDetail | null> {
  await ensureTables();
  const rows = await prisma.$queryRawUnsafe<PeriodDetail[]>(
    `SELECT "period","cik","filedAt","amendedAt","accessions","total","positions","holdings","previous","changes"
     FROM "InvestorPeriod" WHERE "slug" = $1 AND "period" = $2`,
    slug,
    period,
  );
  return rows[0] ?? null;
}

export type ActivityRow = { period: string; previous: string | null; total: number; changes: PortfolioPeriod["changes"] };

export async function readActivity(slug: string): Promise<ActivityRow[]> {
  await ensureTables();
  return prisma.$queryRawUnsafe<ActivityRow[]>(
    `SELECT "period","previous","total","changes" FROM "InvestorPeriod" WHERE "slug" = $1 ORDER BY "period" DESC`,
    slug,
  );
}

export type HoldingPoint = { period: string; total: number; s: number; v: number };

/** One security across every stored quarter of an investor (zero where it was not held). */
export async function readHoldingHistory(slug: string, cusip: string): Promise<HoldingPoint[]> {
  await ensureTables();
  return prisma.$queryRawUnsafe<HoldingPoint[]>(
    `SELECT p."period", p."total",
       COALESCE((SELECT sum((h->>'s')::double precision) FROM jsonb_array_elements(p."holdings") h WHERE h->>'c' = $2 AND h->>'p' IS NULL), 0) AS s,
       COALESCE((SELECT sum((h->>'v')::double precision) FROM jsonb_array_elements(p."holdings") h WHERE h->>'c' = $2 AND h->>'p' IS NULL), 0) AS v
     FROM "InvestorPeriod" p WHERE p."slug" = $1 ORDER BY p."period"`,
    slug,
    cusip,
  );
}

export type ValuePoint = { slug: string; period: string; total: number; positions: number };

/** Portfolio value of every stored quarter of every investor (for trend lines). */
export async function readValueHistory(slug?: string): Promise<ValuePoint[]> {
  await ensureTables();
  return slug
    ? prisma.$queryRawUnsafe<ValuePoint[]>(
        `SELECT "slug","period","total","positions" FROM "InvestorPeriod" WHERE "slug" = $1 ORDER BY "period"`,
        slug,
      )
    : prisma.$queryRawUnsafe<ValuePoint[]>(`SELECT "slug","period","total","positions" FROM "InvestorPeriod" ORDER BY "slug","period"`);
}

export type TradeRow = { period: string; change: PortfolioPeriod["changes"][number] };

/** Every quarter in which an investor traded one security (options left out). */
export async function readTradesFor(slug: string, cusip: string): Promise<TradeRow[]> {
  await ensureTables();
  return prisma.$queryRawUnsafe<TradeRow[]>(
    `SELECT p."period", ch AS change FROM "InvestorPeriod" p, jsonb_array_elements(p."changes") ch
     WHERE p."slug" = $1 AND ch->>'c' = $2 AND ch->>'p' IS NULL ORDER BY p."period"`,
    slug,
    cusip,
  );
}
