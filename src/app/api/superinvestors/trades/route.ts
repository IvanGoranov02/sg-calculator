import { superInvestorBySlug } from "@/lib/superinvestors/investors";
import { readTradesFor } from "@/lib/superinvestors/store";

export const dynamic = "force-dynamic";

/** The quarters an investor bought or sold one security, for marking them on its price chart. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const slug = url.searchParams.get("slug") ?? "";
  const cusip = (url.searchParams.get("cusip") ?? "").toUpperCase();
  if (!superInvestorBySlug(slug) || !/^[0-9A-Z]{9}$/.test(cusip)) return Response.json({ error: "Invalid request" }, { status: 400 });
  try {
    const trades = (await readTradesFor(slug, cusip)).filter((t) => t.change.kind !== "split");
    return Response.json({ trades }, { headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" } });
  } catch {
    return Response.json({ error: "Unavailable" }, { status: 503 });
  }
}
