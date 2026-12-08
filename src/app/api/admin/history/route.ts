import { requireAdminSession } from "@/lib/admin";
import { historyStats, listCompanies } from "@/lib/verified/periodStore";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * Every company with stored statements: how far back its years and quarters reach, which
 * sources they came from, and when something was last added. For checking the collection.
 */
export async function GET() {
  const g = await requireAdminSession();
  if (!g.ok) return Response.json({ error: g.status === 401 ? "Unauthorized" : "Forbidden" }, { status: g.status });
  try {
    const [stats, companies] = await Promise.all([historyStats(), listCompanies()]);
    const bySymbol = new Map<
      string,
      {
        symbol: string;
        name: string | null;
        years: number;
        yearFrom: string | null;
        yearTo: string | null;
        quarters: number;
        quarterFrom: string | null;
        quarterTo: string | null;
        sources: Record<string, number>;
        addedAt: string | null;
        recent: number;
        depth: number;
        currency: string | null;
      }
    >();
    const meta = new Map(companies.map((c) => [c.symbol, c]));
    for (const s of stats) {
      let r = bySymbol.get(s.symbol);
      if (!r) {
        const c = meta.get(s.symbol);
        r = {
          symbol: s.symbol,
          name: c?.name ?? null,
          years: 0,
          yearFrom: null,
          yearTo: null,
          quarters: 0,
          quarterFrom: null,
          quarterTo: null,
          sources: {},
          addedAt: null,
          recent: 0,
          depth: c?.depth ?? 0,
          currency: c?.currency ?? null,
        };
        bySymbol.set(s.symbol, r);
      }
      const min = (a: string | null, b: string) => (a == null || b < a ? b : a);
      const max = (a: string | null, b: string) => (a == null || b > a ? b : a);
      if (s.kind === "A") {
        r.years += s.n;
        r.yearFrom = min(r.yearFrom, s.first);
        r.yearTo = max(r.yearTo, s.last);
      } else {
        r.quarters += s.n;
        r.quarterFrom = min(r.quarterFrom, s.first);
        r.quarterTo = max(r.quarterTo, s.last);
      }
      r.sources[s.source] = (r.sources[s.source] ?? 0) + s.n;
      const added = new Date(s.addedAt).toISOString();
      r.addedAt = max(r.addedAt, added);
      r.recent += s.recent;
    }
    return Response.json({ items: [...bySymbol.values()] });
  } catch {
    return Response.json({ error: "Database unavailable." }, { status: 503 });
  }
}
