import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { cookies } from "next/headers";

import { TERMS_VERSION } from "@/config/legal";
import { acceptCurrentTerms } from "@/lib/accountTerms";
import { isAdminEmail } from "@/lib/admin";
import { TERMS_ACCEPT_COOKIE } from "@/lib/consent";
import { prisma } from "@/lib/prisma";

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: PrismaAdapter(prisma),
  providers: [
    Google({
      clientId: process.env.AUTH_GOOGLE_ID,
      clientSecret: process.env.AUTH_GOOGLE_SECRET,
    }),
  ],
  session: { strategy: "database" },
  pages: { signIn: "/login" },
  trustHost: true,
  callbacks: {
    session({ session, user }) {
      session.user.id = user.id;
      session.user.isAdmin = isAdminEmail(user.email);
      const accepted = user as { termsAcceptedAt?: Date | string | null; termsVersion?: string | null };
      session.user.termsVersion = accepted.termsVersion ?? null;
      session.user.termsAcceptedAt = accepted.termsAcceptedAt
        ? new Date(accepted.termsAcceptedAt).toISOString()
        : null;
      return session;
    },
  },
  events: {
    async signIn({ user }) {
      try {
        const jar = await cookies();
        if (jar.get(TERMS_ACCEPT_COOKIE)?.value === TERMS_VERSION && user.id) {
          await acceptCurrentTerms(user.id);
        }
      } catch (error) {
        console.error("[legal] terms acceptance was not stored at sign-in", error);
      }
    },
  },
});
