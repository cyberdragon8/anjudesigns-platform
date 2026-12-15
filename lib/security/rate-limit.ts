import "server-only";
import { sql } from "drizzle-orm";
import { headers } from "next/headers";
import { db } from "@/lib/db";
import { rateLimits } from "@/lib/db/schema";

// Counts a request against a limit and says whether it may go ahead. One statement does the read and the
// write, so two requests arriving together cannot both slip under the limit. The window is fixed: it
// starts at the first request and the count resets once it has passed.
export async function allowRequest(key: string, max: number, windowSeconds: number): Promise<boolean> {
  // Browser tests sign the same people in many times over. Never switched off in production.
  if (process.env.RATE_LIMITS === "off" && process.env.NODE_ENV !== "production") return true;
  const now = Date.now();
  const windowStart = now - windowSeconds * 1000;
  const rows = await db
    .insert(rateLimits)
    .values({ key: `app:${key}`.slice(0, 300), count: 1, lastRequest: now })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`case when ${rateLimits.lastRequest} <= ${windowStart} then 1 else ${rateLimits.count} + 1 end`,
        lastRequest: sql`case when ${rateLimits.lastRequest} <= ${windowStart} then ${now} else ${rateLimits.lastRequest} end`,
      },
    })
    .returning({ count: rateLimits.count });
  return (rows[0]?.count ?? 1) <= max;
}

// The address the request came from, as reported by the platform. Used only as a rate limit key.
export async function clientIp(): Promise<string> {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "unknown").trim().slice(0, 60) || "unknown";
}

// Removes counters that are long finished. Run from a daily job.
export async function clearOldRateLimits(olderThanSeconds = 24 * 60 * 60): Promise<void> {
  await db.delete(rateLimits).where(sql`${rateLimits.lastRequest} < ${Date.now() - olderThanSeconds * 1000}`);
}
