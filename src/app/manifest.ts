import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "StockGauge by Vrozex",
    short_name: "StockGauge",
    description: "Stock analysis, DCF, and watchlist.",
    start_url: "/",
    display: "standalone",
    background_color: "#0b1223",
    theme_color: "#0f1729",
    icons: [
      { src: "/brand/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
