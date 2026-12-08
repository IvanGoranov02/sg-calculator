import { requireAdminSession } from "@/lib/admin";
import { buildReport } from "@/lib/analytics/store";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Site statistics for the admin page; `days` is 1, 7, 30, 90 or 365. */
export async function GET(req: Request) {
  const g = await requireAdminSession();
  if (!g.ok) return Response.json({ error: g.status === 401 ? "Unauthorized" : "Forbidden" }, { status: g.status });
  const raw = Number(new URL(req.url).searchParams.get("days"));
  const days = [1, 7, 30, 90, 365].includes(raw) ? raw : 30;
  try {
    return Response.json(await buildReport(days), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[admin/analytics]", e);
    return Response.json({ error: "Could not build the report" }, { status: 500 });
  }
}
