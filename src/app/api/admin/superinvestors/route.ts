import { requireAdminSession } from "@/lib/admin";
import { SUPER_INVESTORS } from "@/lib/superinvestors/investors";
import { readLatestAll, readStates } from "@/lib/superinvestors/store";
import { runSuperInvestorSync } from "@/lib/superinvestors/sync";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function gate(): Promise<Response | null> {
  const g = await requireAdminSession();
  if (g.ok) return null;
  return Response.json({ error: g.status === 401 ? "Unauthorized" : "Forbidden" }, { status: g.status });
}

/** Collection state of every followed investor. */
export async function GET() {
  const denied = await gate();
  if (denied) return denied;
  try {
    const [states, latest] = await Promise.all([readStates(), readLatestAll()]);
    const items = SUPER_INVESTORS.map((inv) => {
      const s = states.find((x) => x.slug === inv.slug);
      const l = latest.find((x) => x.slug === inv.slug);
      return {
        slug: inv.slug,
        person: inv.person,
        firm: inv.firm,
        checkedAt: s?.checkedAt ? new Date(s.checkedAt).toISOString() : null,
        waiting: s?.waiting ?? null,
        failed: s?.failed ?? 0,
        quarters: l?.quarters ?? 0,
        firstPeriod: l?.firstPeriod ?? null,
        latestPeriod: l?.period ?? null,
        latestFiledAt: l?.filedAt ?? null,
      };
    });
    return Response.json({ items });
  } catch {
    return Response.json({ error: "Database unavailable." }, { status: 503 });
  }
}

/** `{ action: "run" }` runs one collection pass. */
export async function POST() {
  const denied = await gate();
  if (denied) return denied;
  try {
    return Response.json(await runSuperInvestorSync(45_000));
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Run failed." }, { status: 500 });
  }
}
