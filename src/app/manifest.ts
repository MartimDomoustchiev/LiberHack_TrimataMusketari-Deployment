import type { MetadataRoute } from "next";
import { bg } from "@/lib/i18n/dictionaries";

/** Lets phones install OneForAll like an app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "OneForAll",
    short_name: "OneForAll",
    description: `${bg.common.appTagline}.`,
    lang: "bg",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#fafafc",
    theme_color: "#ffffff",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
  };
}
