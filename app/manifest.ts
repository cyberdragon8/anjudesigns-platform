import type { MetadataRoute } from "next";
import { SITE_DESCRIPTION, SITE_NAME } from "@/lib/metadata";

// Lets the studio and its clients add Studio Anju to a phone, tablet or computer and open it full screen like
// an app. It opens on the dashboard, where a client sees their project home instead. Anyone signed out is sent
// to sign in first. The id stays as it was first published, so apps already installed keep updating.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: SITE_NAME,
    short_name: SITE_NAME,
    description: SITE_DESCRIPTION,
    id: "/portal",
    start_url: "/dashboard",
    scope: "/",
    lang: "en-AU",
    display: "standalone",
    orientation: "any",
    background_color: "#f4f2ee",
    theme_color: "#f4f2ee",
    categories: ["business", "productivity"],
    icons: [
      { src: "/brand/studio-anju-icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/brand/studio-anju-icon.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/brand/apple-touch-icon.png", sizes: "180x180", type: "image/png", purpose: "any" },
      { src: "/brand/studio-anju-icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
    ],
  };
}
