import type { Metadata } from "next";

import { SettingsScreen } from "@/components/settings/SettingsScreen";
import { privateRobots } from "@/lib/indexing";

export const metadata: Metadata = { title: "Settings", robots: privateRobots };

export default function SettingsPage() {
  return <SettingsScreen />;
}
