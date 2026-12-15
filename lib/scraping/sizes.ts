import "server-only";
import { and, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { FetchStatusError } from "@/lib/net/safe-fetch";
import { products } from "@/lib/db/schema";
import { parseDimensions } from "./dimensions";
import { parseJsonLdProducts } from "./jsonld";
import { allowedByRobots, fetchSupplierPage, loadRobots } from "./supplier-fetch";
import { stripHtml } from "./types";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// A product feed lists products and prices but rarely their sizes, which are usually on each product's own
// page. This reads the pages of products that still have no sizes and fills in what it finds. Each page is
// tried once a month at most, so pages that show no sizes are not read on every import.
// Returns how many products it looked at, so a caller can keep going until it returns fewer than the limit.
export async function fillMissingSizes(studioId: string, supplierId: string, options: { limit?: number; useProxy?: boolean; delayMs?: number } = {}): Promise<{ checked: number; sized: number; stopped: boolean }> {
  const limit = options.limit ?? 40;
  const rows = await db
    .select({ id: products.id, url: products.url })
    .from(products)
    .where(
      and(
        eq(products.studioId, studioId),
        eq(products.supplierId, supplierId),
        isNotNull(products.url),
        isNull(products.discontinuedAt),
        isNull(products.widthMm),
        isNull(products.depthMm),
        isNull(products.heightMm),
        sql`(${products.sizeCheckedAt} is null or ${products.sizeCheckedAt} < now() - interval '30 days')`,
      ),
    )
    .limit(limit);

  const robots = new Map<string, string>();
  let sized = 0;
  let checked = 0;
  for (const row of rows) {
    let sizes: ReturnType<typeof parseDimensions> = null;
    try {
      const origin = new URL(row.url!).origin;
      if (!robots.has(origin)) robots.set(origin, await loadRobots(origin, options.useProxy ?? false).catch(() => ""));
      if (allowedByRobots(robots.get(origin) ?? "", row.url!)) {
        const page = await fetchSupplierPage(row.url!, { useProxy: options.useProxy ?? false, accept: "text/html" });
        sizes = parseJsonLdProducts(page.text, row.url!)[0]?.sizes ?? parseDimensions(stripHtml(page.text));
      }
    } catch (error) {
      // The site is refusing or struggling. Stop here and leave the rest untried, so they are read another
      // day and not written off for a month.
      if (error instanceof FetchStatusError && (error.status === 403 || error.status === 429 || error.status >= 500)) return { checked, sized, stopped: true };
      // Any other page that cannot be read is marked as tried and left for next month.
      sizes = null;
    }
    await db.update(products).set({ ...(sizes ?? {}), sizeCheckedAt: new Date() }).where(and(eq(products.studioId, studioId), eq(products.id, row.id)));
    checked++;
    if (sizes) sized++;
    await wait(options.delayMs ?? 600);
  }
  return { checked, sized, stopped: false };
}
