import type { Metadata } from "next";

import { AnalyticsClient } from "@/components/admin/AnalyticsClient";

export const metadata: Metadata = { title: "Admin · Statistics" };

export default function AdminAnalyticsPage() {
  return <AnalyticsClient />;
}
