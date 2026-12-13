import type { Metadata } from "next";
import { WatchlistClient } from "@/components/watchlist/WatchlistClient";
import { privateRobots } from "@/lib/indexing";

export const metadata: Metadata = { title: "Watchlist", robots: privateRobots };

export default function WatchlistPage() {
  return <WatchlistClient />;
}
