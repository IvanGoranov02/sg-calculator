import { prisma } from "@/lib/prisma";
import { parseAdminEmails } from "@/lib/admin";
import type { IncomingEvent } from "@/lib/analytics/classify";
import { sectionOf, symbolOf } from "@/lib/analytics/classify";

/**
 * Site statistics, database part. One row per event in "AnalyticsEvent"; plain table created on
 * first use (the Vercel build does not push the Prisma schema). Admins are never written.
 */

let ensured: Promise<void> | null = null;

function ensureTable(): Promise<void> {
  if (!ensured) {
    ensured = (async () => {
      const exists = await prisma.$queryRawUnsafe<{ ok: boolean }[]>(
        `SELECT to_regclass('"AnalyticsEvent"') IS NOT NULL AS ok`,
      );
      if (exists[0]?.ok === true) return;
      const run = (sql: string) => prisma.$executeRawUnsafe(sql);
      await run(`CREATE TABLE IF NOT EXISTS "AnalyticsEvent" (
        "id" BIGSERIAL PRIMARY KEY,
        "at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "visitor" TEXT NOT NULL,
        "session" TEXT NOT NULL,
        "userId" TEXT,
        "kind" TEXT NOT NULL,
        "path" TEXT NOT NULL,
        "section" TEXT NOT NULL,
        "symbol" TEXT,
        "name" TEXT,
        "detail" JSONB,
        "durationMs" INTEGER,
        "referrer" TEXT,
        "country" TEXT,
        "device" TEXT,
        "browser" TEXT,
        "os" TEXT
      )`);
      await run(`CREATE INDEX IF NOT EXISTS "AnalyticsEvent_at_idx" ON "AnalyticsEvent" ("at")`);
      await run(`CREATE INDEX IF NOT EXISTS "AnalyticsEvent_user_idx" ON "AnalyticsEvent" ("userId", "at")`);
      await run(`ALTER TABLE "AnalyticsEvent" ENABLE ROW LEVEL SECURITY`);
      await run(`REVOKE ALL ON "AnalyticsEvent" FROM anon, authenticated`).catch(() => undefined);
    })().catch((e) => {
      ensured = null;
      throw e;
    });
  }
  return ensured;
}

export type VisitContext = {
  visitor: string;
  session: string;
  userId: string | null;
  country: string | null;
  device: string;
  browser: string;
  os: string;
};

export async function writeEvents(ctx: VisitContext, events: IncomingEvent[], refHost: (r?: string) => string | null) {
  if (events.length === 0) return;
  await ensureTable();
  const cols = 15;
  const values: unknown[] = [];
  const rows = events.map((e, i) => {
    values.push(
      ctx.visitor,
      ctx.session,
      ctx.userId,
      e.kind,
      e.path,
      sectionOf(e.path),
      symbolOf(e.path),
      e.name ?? null,
      e.detail ? JSON.stringify(e.detail) : null,
      e.durationMs ?? null,
      e.kind === "view" ? refHost(e.referrer) : null,
      ctx.country,
      ctx.device,
      ctx.browser,
      ctx.os,
    );
    const b = i * cols;
    const p = (k: number) => `$${b + k}`;
    return `(${p(1)},${p(2)},${p(3)},${p(4)},${p(5)},${p(6)},${p(7)},${p(8)},${p(9)}::jsonb,${p(10)}::int,${p(11)},${p(12)},${p(13)},${p(14)},${p(15)})`;
  });
  await prisma.$executeRawUnsafe(
    `INSERT INTO "AnalyticsEvent" ("visitor","session","userId","kind","path","section","symbol","name","detail","durationMs","referrer","country","device","browser","os") VALUES ${rows.join(",")}`,
    ...values,
  );
}

/** Keeps the table small on the free database plan: events older than a year are dropped. */
export async function pruneEvents(): Promise<number> {
  await ensureTable();
  return prisma.$executeRawUnsafe(`DELETE FROM "AnalyticsEvent" WHERE "at" < now() - interval '400 days'`);
}

// ---------------------------------------------------------------- reading (admin only)

type Count = { key: string | null; n: bigint | number; v?: bigint | number; t?: number | null };
const num = (x: bigint | number | null | undefined) => (x == null ? 0 : Number(x));

export type AnalyticsReport = {
  days: number;
  totals: {
    visitors: number;
    sessions: number;
    views: number;
    signedInUsers: number;
    registeredUsers: number;
    newUsers: number;
    activeNow: number;
    avgSessionMs: number;
    bounceRate: number;
    returningVisitors: number;
  };
  daily: { date: string; visitors: number; views: number; users: number; sessions: number }[];
  sections: { key: string; views: number; visitors: number; avgMs: number }[];
  features: { key: string; uses: number; visitors: number }[];
  stocks: { key: string; views: number; visitors: number }[];
  countries: { key: string; visitors: number }[];
  devices: { key: string; visitors: number }[];
  browsers: { key: string; visitors: number }[];
  os: { key: string; visitors: number }[];
  referrers: { key: string; visitors: number }[];
  hours: { hour: number; views: number }[];
  users: {
    id: string;
    name: string | null;
    email: string | null;
    image: string | null;
    firstSeen: string | null;
    lastSeen: string | null;
    sessions: number;
    views: number;
    features: number;
    timeMs: number;
    topSection: string | null;
    holdings: number;
    watchlist: number;
    t212: boolean;
  }[];
};

export async function buildReport(days: number): Promise<AnalyticsReport> {
  await ensureTable();
  const since = new Date(Date.now() - days * 86_400_000);
  const q = <T>(sql: string, ...args: unknown[]) => prisma.$queryRawUnsafe<T[]>(sql, since, ...args);
  const W = `"at" >= $1`;

  const [tot] = await q<{ visitors: bigint; sessions: bigint; views: bigint; users: bigint }>(
    `SELECT count(DISTINCT "visitor") visitors, count(DISTINCT "session") sessions,
            count(*) FILTER (WHERE "kind"='view') views, count(DISTINCT "userId") users
     FROM "AnalyticsEvent" WHERE ${W}`,
  );
  const [sess] = await q<{ avg: number | null; bounce: number | null }>(
    `WITH s AS (
       SELECT "session", count(*) FILTER (WHERE "kind"='view') views,
              greatest(extract(epoch FROM max("at") - min("at")) * 1000, coalesce(sum("durationMs"), 0)) ms
       FROM "AnalyticsEvent" WHERE ${W} GROUP BY "session")
     SELECT avg(ms)::float8 avg, avg(CASE WHEN views <= 1 THEN 1 ELSE 0 END)::float8 bounce FROM s`,
  );
  const [ret] = await q<{ n: bigint }>(
    `SELECT count(*) n FROM (
       SELECT "visitor" FROM "AnalyticsEvent" WHERE ${W} GROUP BY "visitor" HAVING count(DISTINCT "session") > 1) r`,
  );
  const [now] = await prisma.$queryRawUnsafe<{ n: bigint }[]>(
    `SELECT count(DISTINCT "visitor") n FROM "AnalyticsEvent" WHERE "at" >= now() - interval '5 minutes'`,
  );

  const daily = await q<{ d: string; visitors: bigint; views: bigint; users: bigint; sessions: bigint }>(
    `SELECT to_char(date_trunc('day', "at" AT TIME ZONE 'Europe/Sofia'), 'YYYY-MM-DD') d,
            count(DISTINCT "visitor") visitors, count(*) FILTER (WHERE "kind"='view') views,
            count(DISTINCT "userId") users, count(DISTINCT "session") sessions
     FROM "AnalyticsEvent" WHERE ${W} GROUP BY 1 ORDER BY 1`,
  );
  const sections = await q<Count>(
    `SELECT "section" AS key, count(*) FILTER (WHERE "kind"='view') n, count(DISTINCT "visitor") v,
            avg("durationMs") FILTER (WHERE "kind"='leave')::float8 t
     FROM "AnalyticsEvent" WHERE ${W} GROUP BY 1 ORDER BY 2 DESC`,
  );
  const features = await q<Count>(
    `SELECT "name" AS key, count(*) n, count(DISTINCT "visitor") v
     FROM "AnalyticsEvent" WHERE ${W} AND "kind"='feature' GROUP BY 1 ORDER BY 2 DESC LIMIT 60`,
  );
  const stocks = await q<Count>(
    `SELECT "symbol" AS key, count(*) n, count(DISTINCT "visitor") v
     FROM "AnalyticsEvent" WHERE ${W} AND "kind"='view' AND "symbol" IS NOT NULL GROUP BY 1 ORDER BY 2 DESC LIMIT 40`,
  );
  const by = (col: string, limit = 20) =>
    q<Count>(
      `SELECT coalesce("${col}", '—') AS key, count(DISTINCT "visitor") n
       FROM "AnalyticsEvent" WHERE ${W} GROUP BY 1 ORDER BY 2 DESC LIMIT ${limit}`,
    );
  const [countries, devices, browsers, os] = await Promise.all([by("country", 30), by("device"), by("browser"), by("os")]);
  const referrers = await q<Count>(
    `SELECT coalesce("referrer", 'direct') AS key, count(DISTINCT "visitor") n
     FROM "AnalyticsEvent" WHERE ${W} AND "kind"='view' GROUP BY 1 ORDER BY 2 DESC LIMIT 20`,
  );
  const hours = await q<{ h: number; n: bigint }>(
    `SELECT extract(hour FROM "at" AT TIME ZONE 'Europe/Sofia')::int h, count(*) n
     FROM "AnalyticsEvent" WHERE ${W} AND "kind"='view' GROUP BY 1 ORDER BY 1`,
  );

  // Every registered account except admins, with what they did in the range and all-time first/last visit.
  const admins = parseAdminEmails();
  const users = await prisma.$queryRawUnsafe<
    {
      id: string;
      name: string | null;
      email: string | null;
      image: string | null;
      first: Date | null;
      last: Date | null;
      sessions: bigint | null;
      views: bigint | null;
      features: bigint | null;
      ms: number | null;
      top: string | null;
      holdings: bigint;
      watchlist: bigint;
      t212: boolean;
    }[]
  >(
    `SELECT u."id", u."name", u."email", u."image",
            a.first, a.last, r.sessions, r.views, r.features, r.ms, r.top,
            (SELECT count(*) FROM "PortfolioHolding" h WHERE h."userId" = u."id") holdings,
            (SELECT count(*) FROM "WatchlistSymbol" w WHERE w."userId" = u."id") watchlist,
            EXISTS (SELECT 1 FROM "Trading212Connection" t WHERE t."userId" = u."id") t212
     FROM "User" u
     LEFT JOIN (SELECT "userId", min("at") first, max("at") last FROM "AnalyticsEvent" WHERE "userId" IS NOT NULL GROUP BY 1) a
       ON a."userId" = u."id"
     LEFT JOIN (
       SELECT "userId", count(DISTINCT "session") sessions, count(*) FILTER (WHERE "kind"='view') views,
              count(*) FILTER (WHERE "kind"='feature') features, coalesce(sum("durationMs"), 0)::float8 ms,
              mode() WITHIN GROUP (ORDER BY "section") FILTER (WHERE "kind"='view') top
       FROM "AnalyticsEvent" WHERE "at" >= $1 AND "userId" IS NOT NULL GROUP BY 1) r
       ON r."userId" = u."id"
     WHERE NOT (lower(coalesce(u."email", '')) = ANY($2::text[]))
     ORDER BY a.last DESC NULLS LAST, u."email"`,
    since,
    admins,
  );
  const newUsers = users.filter((u) => u.first && u.first >= since).length;

  const list = (rows: Count[]) => rows.map((r) => ({ key: r.key ?? "—", visitors: num(r.n) }));
  return {
    days,
    totals: {
      visitors: num(tot?.visitors),
      sessions: num(tot?.sessions),
      views: num(tot?.views),
      signedInUsers: num(tot?.users),
      registeredUsers: users.length,
      newUsers,
      activeNow: num(now?.n),
      avgSessionMs: sess?.avg ?? 0,
      bounceRate: sess?.bounce ?? 0,
      returningVisitors: num(ret?.n),
    },
    daily: daily.map((d) => ({
      date: d.d,
      visitors: num(d.visitors),
      views: num(d.views),
      users: num(d.users),
      sessions: num(d.sessions),
    })),
    sections: sections.map((r) => ({ key: r.key ?? "—", views: num(r.n), visitors: num(r.v), avgMs: r.t ?? 0 })),
    features: features.map((r) => ({ key: r.key ?? "—", uses: num(r.n), visitors: num(r.v) })),
    stocks: stocks.map((r) => ({ key: r.key ?? "—", views: num(r.n), visitors: num(r.v) })),
    countries: list(countries),
    devices: list(devices),
    browsers: list(browsers),
    os: list(os),
    referrers: list(referrers),
    hours: hours.map((h) => ({ hour: h.h, views: num(h.n) })),
    users: users.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      image: u.image,
      firstSeen: u.first?.toISOString() ?? null,
      lastSeen: u.last?.toISOString() ?? null,
      sessions: num(u.sessions),
      views: num(u.views),
      features: num(u.features),
      timeMs: u.ms ?? 0,
      topSection: u.top,
      holdings: num(u.holdings),
      watchlist: num(u.watchlist),
      t212: Boolean(u.t212),
    })),
  };
}

export type UserTimelineEvent = {
  at: string;
  kind: string;
  path: string;
  section: string;
  name: string | null;
  detail: Record<string, unknown> | null;
  durationMs: number | null;
  device: string | null;
  country: string | null;
};

/** Latest events of one account, newest first. */
export async function userTimeline(userId: string, limit = 300): Promise<UserTimelineEvent[]> {
  await ensureTable();
  const rows = await prisma.$queryRawUnsafe<
    { at: Date; kind: string; path: string; section: string; name: string | null; detail: unknown; durationMs: number | null; device: string | null; country: string | null }[]
  >(
    `SELECT "at","kind","path","section","name","detail","durationMs","device","country"
     FROM "AnalyticsEvent" WHERE "userId" = $1 ORDER BY "at" DESC LIMIT $2`,
    userId,
    limit,
  );
  return rows.map((r) => ({
    at: r.at.toISOString(),
    kind: r.kind,
    path: r.path,
    section: r.section,
    name: r.name,
    detail: (r.detail as Record<string, unknown> | null) ?? null,
    durationMs: r.durationMs,
    device: r.device,
    country: r.country,
  }));
}
