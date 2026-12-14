import type { Metadata } from "next";

import { LegalDocument } from "@/components/legal/LegalDocument";

export const metadata: Metadata = {
  title: "Terms of Service",
  description: "Terms for using vrozex: an information site, not a broker and not investment advice.",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return <LegalDocument page="terms" />;
}
