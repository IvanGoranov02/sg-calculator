import type { Metadata } from "next";

import { LegalDocument } from "@/components/legal/LegalDocument";

export const metadata: Metadata = {
  title: "Investment disclaimer",
  description: "vrozex is information only. It is not investment advice and does not guarantee market data.",
  alternates: { canonical: "/disclaimer" },
};

export default function DisclaimerPage() {
  return <LegalDocument page="disclaimer" />;
}
