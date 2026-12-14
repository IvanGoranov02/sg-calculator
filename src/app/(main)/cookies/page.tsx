import type { Metadata } from "next";

import { LegalDocument } from "@/components/legal/LegalDocument";

export const metadata: Metadata = {
  title: "Cookie Policy",
  description: "Cookies and browser storage used by vrozex, including what needs consent.",
  alternates: { canonical: "/cookies" },
};

export default function CookiesPage() {
  return <LegalDocument page="cookies" />;
}
