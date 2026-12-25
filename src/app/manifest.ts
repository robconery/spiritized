import type { MetadataRoute } from "next";
import { wire } from "@/wiring";

/** Lets a phone put the floor on its home screen. It opens on the floor, which works with no signal. */
export default function manifest(): MetadataRoute.Manifest {
  const { appName } = wire();
  return {
    id: "/app/floor",
    name: appName,
    short_name: appName,
    description: "Log distillery work from your phone, with or without a signal.",
    start_url: "/app/floor",
    scope: "/",
    display: "standalone",
    background_color: "#1b1410",
    theme_color: "#f3f1ec",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
