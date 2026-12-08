import type { Metadata } from "next";

import { SuperInvestorsAdminClient } from "@/components/admin/SuperInvestorsAdminClient";

export const metadata: Metadata = { title: "Admin · Superinvestors" };

export default function AdminSuperInvestorsPage() {
  return <SuperInvestorsAdminClient />;
}
