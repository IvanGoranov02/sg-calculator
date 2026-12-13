import type { MetadataRoute } from "next";

import { PUBLIC_HOME_COPY } from "@/lib/publicHomeCopy";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "vrozex",
    short_name: "vrozex",
    description: PUBLIC_HOME_COPY.en.description,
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
