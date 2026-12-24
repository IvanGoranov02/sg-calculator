import type { Metadata } from "next";
import { getMessage } from "@/lib/i18n/messages";
import { StockAnalysisLanding } from "@/components/stock/StockAnalysisLanding";

export const metadata: Metadata = {
  title: "Stock Analysis",
  description: getMessage("en", "home.stock"),
  alternates: { canonical: "/stock" },
};

export const dynamic = "force-dynamic";

export default function StockLandingPage() {
  return <StockAnalysisLanding />;
}
