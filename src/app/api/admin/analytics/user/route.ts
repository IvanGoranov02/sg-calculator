import { requireAdminSession } from "@/lib/admin";
import { userTimeline } from "@/lib/analytics/store";

export const dynamic = "force-dynamic";

/** Latest events of one account, for the admin statistics page. */
export async function GET(req: Request) {
  const g = await requireAdminSession();
  if (!g.ok) return Response.json({ error: g.status === 401 ? "Unauthorized" : "Forbidden" }, { status: g.status });
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!/^[a-zA-Z0-9_-]{5,64}$/.test(id)) return Response.json({ error: "Bad id" }, { status: 400 });
  try {
    return Response.json({ events: await userTimeline(id) }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[admin/analytics/user]", e);
    return Response.json({ error: "Could not read the events" }, { status: 500 });
  }
}
