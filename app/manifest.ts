import type { MetadataRoute } from "next";

// Lets a client add Studio Anju to their phone or iPad home screen and open it full screen like an app.
// It opens on the client home. Anyone signed out is sent to sign in first, and the studio is sent to its dashboard.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Studio Anju",
    short_name: "Studio Anju",
    description: "Your interior design project, presentations and messages with your designer.",
    id: "/portal",
    start_url: "/portal",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#f4f2ee",
    theme_color: "#f4f2ee",
    icons: [
      { src: "/brand/studio-anju-icon.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/brand/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  };
}
