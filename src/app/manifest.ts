import type { MetadataRoute } from "next";
import { bg } from "@/lib/i18n/dictionaries";
import { isV3Enabled } from "@/lib/compat/contracts-shim";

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
    // Android: share a job link from the phone's browser to OneForAll. It opens /jobs?link=…&text=…&title=…, which only
    // fills the "paste a job link" box. Behind the v3 flag, like the page itself. (`share_target` is part of Next's
    // MetadataRoute.Manifest type, so no cast is needed.)
    ...(isV3Enabled() ? { share_target: { action: "/jobs", method: "GET" as const, params: { url: "link", text: "text", title: "title" } } } : {}),
  };
}
