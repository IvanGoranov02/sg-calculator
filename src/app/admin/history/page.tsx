import type { Metadata } from "next";

import { HistoryListClient } from "@/components/admin/HistoryListClient";

export const metadata: Metadata = { title: "Admin · Collected history" };

export default function AdminHistoryPage() {
  return <HistoryListClient />;
}
