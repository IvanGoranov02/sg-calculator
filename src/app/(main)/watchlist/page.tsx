import type { Metadata } from "next";
import { WatchlistClient } from "@/components/watchlist/WatchlistClient";

export const metadata: Metadata = { title: "Watchlist", alternates: { canonical: "/watchlist" } };

export default function WatchlistPage() {
  return <WatchlistClient />;
}
