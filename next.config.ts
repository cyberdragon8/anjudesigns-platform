import createMDX from "@next/mdx";
import type { NextConfig } from "next";
import { withWorkflow } from "workflow/next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  // These run as plain Node packages on the server.
  serverExternalPackages: ["@react-pdf/renderer", "mammoth", "undici"],
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

// Plugin names are strings so Turbopack can load them.
const withMDX = createMDX({ options: { remarkPlugins: ["remark-gfm"] } });

// withWorkflow enables durable background jobs (the "use workflow" and "use step" directives).
export default withWorkflow(withMDX(nextConfig));
