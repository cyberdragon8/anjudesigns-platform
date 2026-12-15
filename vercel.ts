import type { VercelConfig } from "@vercel/config/v1";

// Functions run in Sydney, next to the Neon database.
export const config: VercelConfig = {
  framework: "nextjs",
  regions: ["syd1"],
};
