import { auth } from "@/auth";
import { isAdminEmail } from "@/lib/admin";
import { browserOf, cleanEvents, deviceOf, isBot, osOf, referrerHost, validId } from "@/lib/analytics/classify";
import { writeEvents } from "@/lib/analytics/store";

export const dynamic = "force-dynamic";

/**
 * Site statistics intake. The browser sends a small batch of events (page views, time on page,
 * features used). Admins and bots are not recorded. Always answers 204 so tracking never shows
 * an error to a visitor.
 */
export async function POST(req: Request) {
  const done = () => new Response(null, { status: 204 });
  try {
    const ua = req.headers.get("user-agent") ?? "";
    if (isBot(ua)) return done();
    const text = await req.text();
    if (text.length > 20_000) return done();
    const body = JSON.parse(text) as { visitor?: unknown; session?: unknown; events?: unknown };
    if (!validId(body.visitor) || !validId(body.session)) return done();
    const events = cleanEvents(body.events);
    if (events.length === 0) return done();

    const session = await auth();
    if (isAdminEmail(session?.user?.email)) return done();

    const host = req.headers.get("host");
    const country = req.headers.get("x-vercel-ip-country");
    await writeEvents(
      {
        visitor: body.visitor,
        session: body.session,
        userId: session?.user?.id ?? null,
        country: country && /^[A-Z]{2}$/.test(country) ? country : null,
        device: deviceOf(ua),
        browser: browserOf(ua),
        os: osOf(ua),
      },
      events,
      (r) => referrerHost(r, host),
    );
  } catch (e) {
    console.error("[analytics] intake failed", e);
  }
  return done();
}
