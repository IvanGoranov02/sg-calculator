import { requireAdminSession } from "@/lib/admin";
import { SETTING_ALPHA_VANTAGE_KEY, writeSecretSetting } from "@/lib/appSettings";
import {
  alphaVantageKey,
  alphaVantageKeySource,
  checkAlphaVantageKey,
  loadAlphaVantageKey,
  setSavedAlphaVantageKey,
} from "@/lib/verified/alphaVantage";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function gate(): Promise<Response | null> {
  const g = await requireAdminSession();
  if (g.ok) return null;
  return Response.json({ error: g.status === 401 ? "Unauthorized" : "Forbidden" }, { status: g.status });
}

/** Never the key itself: where it comes from and its last characters. */
function keyState() {
  const key = alphaVantageKey();
  return { source: alphaVantageKeySource(), hint: key ? `…${key.slice(-4)}` : null };
}

export async function GET() {
  const denied = await gate();
  if (denied) return denied;
  await loadAlphaVantageKey().catch(() => null);
  return Response.json({ alphaVantage: keyState() });
}

/** `{ alphaVantageKey: "…" }` saves a key after one test request; `null` removes it. */
export async function POST(request: Request) {
  const denied = await gate();
  if (denied) return denied;
  const body = (await request.json().catch(() => null)) as { alphaVantageKey?: unknown } | null;
  const raw = body?.alphaVantageKey;
  if (raw !== null && typeof raw !== "string") return Response.json({ error: "Missing key." }, { status: 400 });
  const key = typeof raw === "string" ? raw.trim() : null;
  if (key !== null && !/^[A-Za-z0-9]{8,64}$/.test(key)) {
    return Response.json({ error: "A key is 8 to 64 letters and digits." }, { status: 400 });
  }
  try {
    if (key) {
      const check = await checkAlphaVantageKey(key);
      if (!check.ok) return Response.json({ error: `Alpha Vantage refused the key: ${check.message ?? "unknown reason"}` }, { status: 400 });
    }
    await writeSecretSetting(SETTING_ALPHA_VANTAGE_KEY, key);
    setSavedAlphaVantageKey(key);
    return Response.json({ alphaVantage: keyState() });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Could not save." }, { status: 500 });
  }
}
