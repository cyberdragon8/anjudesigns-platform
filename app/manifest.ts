import type { MetadataRoute } from "next";

// Lets a client add the presentation to their iPad home screen and open it full screen like an app.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Studio Anju",
    short_name: "Studio Anju",
    description: "Interior design presentations from your designer.",
    start_url: "/sign-in",
    display: "standalone",
    background_color: "#f7f3ed",
    theme_color: "#f7f3ed",
    icons: [{ src: "/brand/studio-anju-mark.png", sizes: "512x512", type: "image/png" }],
  };
}
