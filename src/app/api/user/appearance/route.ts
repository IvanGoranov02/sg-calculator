import { auth } from "@/auth";
import { appearanceFromUnknown, normalizeAppearance, shouldKeepStoredAppearance } from "@/lib/appearance/appearance";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { appearance: true },
    });
    return Response.json({ appearance: user?.appearance ?? null });
  } catch (error) {
    console.error("appearance read failed", error);
    return Response.json({ appearance: null });
  }
}

export async function PUT(request: Request) {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });

  let text: string;
  try {
    text = await request.text();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  if (text.length > 8000) return Response.json({ error: "Payload too large" }, { status: 400 });

  let body: unknown;
  try {
    body = JSON.parse(text) as unknown;
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const raw =
    body && typeof body === "object" && "appearance" in body
      ? (body as { appearance?: unknown }).appearance
      : body;
  if (raw == null || typeof raw !== "object") {
    return Response.json({ error: "Expected an appearance object" }, { status: 400 });
  }

  const appearance = normalizeAppearance(raw);
  try {
    const existing = await prisma.user.findUnique({
      where: { id: userId },
      select: { appearance: true },
    });
    const stored = appearanceFromUnknown(existing?.appearance);
    if (shouldKeepStoredAppearance(stored, appearance)) {
      return Response.json({ appearance: stored });
    }
    await prisma.user.update({
      where: { id: userId },
      data: { appearance },
    });
  } catch (error) {
    console.error("appearance write failed", error);
    return Response.json({ error: "Unavailable" }, { status: 503 });
  }
  return Response.json({ appearance: appearanceFromUnknown(appearance) });
}
