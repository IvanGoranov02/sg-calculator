import type { Metadata } from "next";
import { Suspense } from "react";

import { PortfolioClient } from "@/components/portfolio/PortfolioClient";
import { privateRobots } from "@/lib/indexing";

export const metadata: Metadata = { title: "Portfolio", robots: privateRobots };

export default function PortfolioPage() {
  return (
    <Suspense
      fallback={
        <div className="flex items-center gap-2 text-muted-foreground">
          Loading portfolio…
        </div>
      }
    >
      <PortfolioClient />
    </Suspense>
  );
}
