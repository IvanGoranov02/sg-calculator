import type { Metadata } from "next";

import { AccountPrivacyPanel } from "@/components/account/AccountPrivacyPanel";
import { privateRobots } from "@/lib/indexing";

export const metadata: Metadata = {
  title: "Account",
  description: "Download or delete the data stored for your vrozex account.",
  robots: privateRobots,
};

export default function AccountPage() {
  return <AccountPrivacyPanel />;
}
