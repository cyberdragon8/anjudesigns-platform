import type { VercelConfig } from "@vercel/config/v1";

// Functions run in Sydney, next to the Neon database.
export const config: VercelConfig = {
  framework: "nextjs",
  regions: ["syd1"],
  // 3am Brisbane time: bring new pins in from linked Pinterest boards.
  crons: [{ path: "/api/cron/pinterest-sync", schedule: "0 17 * * *" }],
};
