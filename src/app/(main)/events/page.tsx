import type { Metadata } from "next";
import { getMessage } from "@/lib/i18n/messages";
import { EventsClient } from "@/components/events/EventsClient";

export const metadata: Metadata = {
  title: "Earnings and dividend dates",
  description: getMessage("en", "events.intro"),
  alternates: { canonical: "/events" },
};

export const dynamic = "force-dynamic";

export default function EventsPage() {
  return <EventsClient />;
}
