import type { Metadata } from "next";
import { getMessage } from "@/lib/i18n/messages";
import { CompareClient } from "@/components/compare/CompareClient";
import { initialCompareSlots } from "@/lib/compareMetrics";

export const metadata: Metadata = {
  title: "Compare stocks",
  description: getMessage("en", "compare.intro"),
  alternates: { canonical: "/compare" },
};

export const dynamic = "force-dynamic";

type PageProps = { searchParams: Promise<{ symbols?: string }> };

export default async function ComparePage({ searchParams }: PageProps) {
  const { symbols } = await searchParams;
  return <CompareClient initialSlots={initialCompareSlots(symbols)} />;
}
