import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function DELETE(request: Request) {
  const session = await auth();
  const userId = session?.user?.id;
  const email = session?.user?.email?.trim().toLowerCase() ?? "";
  if (!userId || !email) return Response.json({ error: "Unauthorized" }, { status: 401 });

  let body: { confirmEmail?: unknown };
  try {
    body = (await request.json()) as { confirmEmail?: unknown };
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  const typed = typeof body.confirmEmail === "string" ? body.confirmEmail.trim().toLowerCase() : "";
  if (typed !== email) return Response.json({ error: "Email does not match." }, { status: 400 });

  try {
    await prisma.$executeRaw`DELETE FROM "AnalyticsEvent" WHERE "userId" = ${userId}`.catch((error: unknown) => {
      console.error("[legal] analytics delete skipped", error);
    });
    await prisma.$executeRaw`DELETE FROM "VerificationToken" WHERE "identifier" = ${email}`.catch((error: unknown) => {
      console.error("[legal] verification token delete skipped", error);
    });
    await prisma.user.delete({ where: { id: userId } });
  } catch (error) {
    console.error("[legal] account delete failed", error);
    return Response.json({ error: "Could not delete the account." }, { status: 500 });
  }
  return Response.json({ ok: true });
}
