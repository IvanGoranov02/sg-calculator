import { TERMS_ACCEPT_COOKIE } from "@/lib/consent";
import { acceptCurrentTerms } from "@/lib/accountTerms";
import { TERMS_VERSION } from "@/config/legal";
import { auth } from "@/auth";

export const dynamic = "force-dynamic";

export async function POST() {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return Response.json({ error: "Unauthorized" }, { status: 401 });
  try {
    await acceptCurrentTerms(userId);
  } catch (error) {
    console.error("[legal] terms acceptance failed", error);
    return Response.json({ error: "Could not store acceptance." }, { status: 500 });
  }
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return new Response(JSON.stringify({ ok: true, termsVersion: TERMS_VERSION }), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Set-Cookie": `${TERMS_ACCEPT_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax${secure}`,
    },
  });
}
