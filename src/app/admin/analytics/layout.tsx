import { redirect } from "next/navigation";

import { auth } from "@/auth";
import { isAdminEmail } from "@/lib/admin";

export default async function AdminAnalyticsLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session?.user?.email) {
    redirect("/login?callbackUrl=/admin/analytics");
  }
  if (!isAdminEmail(session.user.email)) {
    redirect("/admin/forbidden");
  }
  return children;
}
