import type { MetadataRoute } from "next";

/** Lets phones install OneForAll like an app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "OneForAll",
    short_name: "OneForAll",
    description: "Твоят напредък е твоето CV.",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#fafafc",
    theme_color: "#ffffff",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
  };
}
