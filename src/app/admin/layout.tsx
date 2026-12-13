import type { Metadata } from "next";

import { AdminShell } from "@/components/admin/AdminShell";
import { privateRobots } from "@/lib/indexing";

export const metadata: Metadata = { robots: privateRobots };

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return <AdminShell>{children}</AdminShell>;
}
