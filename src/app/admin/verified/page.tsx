import type { Metadata } from "next";

import { AlphaVantageKeyCard } from "@/components/admin/AlphaVantageKeyCard";
import { VerifiedListClient } from "@/components/admin/VerifiedListClient";

export const metadata: Metadata = { title: "Admin · Verified data" };

export default function AdminVerifiedPage() {
  return (
    <div className="space-y-6">
      <VerifiedListClient />
      <AlphaVantageKeyCard />
    </div>
  );
}
