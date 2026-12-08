import { runSuperInvestorSync } from "@/lib/superinvestors/sync";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (secret) return request.headers.get("authorization") === `Bearer ${secret}`;
  // Same rule as the fundamentals job: without a secret only the Vercel scheduler. The run is
  // idempotent (each filing is read once), so a spoofed call cannot do more than one pass.
  return (request.headers.get("user-agent") ?? "").includes("vercel-cron");
}

/** Reads new 13F reports of the followed investors (newest first, then older history). */
export async function GET(request: Request) {
  if (!authorized(request)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  try {
    return Response.json({ ok: true, ...(await runSuperInvestorSync(50_000)) });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Run failed." }, { status: 503 });
  }
}
