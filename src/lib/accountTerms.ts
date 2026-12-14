import { TERMS_VERSION } from "@/config/legal";
import { prisma } from "@/lib/prisma";

export async function acceptCurrentTerms(userId: string): Promise<void> {
  await prisma.user.update({
    where: { id: userId },
    data: { termsAcceptedAt: new Date(), termsVersion: TERMS_VERSION },
  });
}
