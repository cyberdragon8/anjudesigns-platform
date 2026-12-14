import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { extractProductsFromPage } from "@/lib/ai/extract-products";
import { embedMissingProducts, markDiscontinued, upsertProducts } from "@/lib/catalogue/upsert";
import { db } from "@/lib/db";
import { scrapeConfigs, scrapeRuns, suppliers, type ScrapeLogEntry } from "@/lib/db/schema";
import { FetchBlockedError, FetchStatusError } from "@/lib/net/safe-fetch";
import { parseJsonLdProducts } from "./jsonld";
import { parseShopifyProducts, SHOPIFY_PAGE_SIZE, shopifyFeedUrl } from "./shopify";
import { looksLikeProductUrl, parseSitemap } from "./site";
import { allowedByRobots, fetchSupplierPage, loadRobots } from "./supplier-fetch";

// One unit of work in a scrape. Each runs as its own durable step, so a long scrape survives restarts.
export type ScrapeTask =
  | { type: "shopify"; startUrl: string; page: number }
  | { type: "sitemap"; url: string; depth: number }
  | { type: "pages"; urls: string[] }
  | { type: "ai"; url: string };

export type ScrapePlan = {
  studioId: string;
  supplierId: string;
  startedAt: string;
  useProxy: boolean;
  maxProducts: number;
  // robots.txt per site origin, fetched once at the start.
  robots: Record<string, string>;
  tasks: ScrapeTask[];
};

export type TaskResult = { seen: number; newTasks: ScrapeTask[] };

// Thrown for problems that will not fix themselves on a retry.
export class PermanentScrapeError extends Error {}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const PAGE_BATCH = 10;

async function record(runId: string, message: string, add: Partial<Record<"pagesFetched" | "productsSeen" | "productsNew" | "pricesChanged" | "proxyRequests", number>> = {}) {
  const entry: ScrapeLogEntry = { at: new Date().toISOString(), message };
  await db
    .update(scrapeRuns)
    .set({
      // Keep the most recent 200 lines.
      log: sql`(case when jsonb_array_length(${scrapeRuns.log}) >= 200 then ${scrapeRuns.log} - 0 else ${scrapeRuns.log} end) || ${JSON.stringify([entry])}::jsonb`,
      pagesFetched: sql`${scrapeRuns.pagesFetched} + ${add.pagesFetched ?? 0}`,
      productsSeen: sql`${scrapeRuns.productsSeen} + ${add.productsSeen ?? 0}`,
      productsNew: sql`${scrapeRuns.productsNew} + ${add.productsNew ?? 0}`,
      pricesChanged: sql`${scrapeRuns.pricesChanged} + ${add.pricesChanged ?? 0}`,
      proxyRequests: sql`${scrapeRuns.proxyRequests} + ${add.proxyRequests ?? 0}`,
    })
    .where(eq(scrapeRuns.id, runId));
}

async function failRun(runId: string, error: string) {
  await db.update(scrapeRuns).set({ status: "failed", error, finishedAt: new Date() }).where(eq(scrapeRuns.id, runId));
}

export async function beginRun(runId: string): Promise<ScrapePlan | null> {
  const [row] = await db
    .select({ run: scrapeRuns, config: scrapeConfigs, supplier: suppliers })
    .from(scrapeRuns)
    .innerJoin(suppliers, eq(scrapeRuns.supplierId, suppliers.id))
    .leftJoin(scrapeConfigs, eq(scrapeConfigs.supplierId, suppliers.id))
    .where(eq(scrapeRuns.id, runId))
    .limit(1);
  if (!row || row.run.status !== "queued") return null;
  const { run, config } = row;

  if (!config || !config.startUrls.length) {
    await failRun(runId, "No start pages are set for this supplier. Add the shop address in the import settings.");
    return null;
  }
  if (config.tier === "browser") {
    await failRun(runId, "Signed in trade portal imports are set up supplier by supplier. Contact support to switch this on for this supplier.");
    return null;
  }

  const robots: Record<string, string> = {};
  try {
    for (const origin of new Set(config.startUrls.map((u) => new URL(u).origin))) robots[origin] = (await loadRobots(origin, config.useProxy)).slice(0, 100_000);
  } catch (error) {
    await failRun(runId, error instanceof FetchBlockedError ? `The supplier's site could not be reached. ${error.message}` : "The supplier's site could not be reached.");
    return null;
  }

  await db.update(scrapeRuns).set({ status: "running" }).where(eq(scrapeRuns.id, runId));
  await record(runId, `Started. ${config.startUrls.length === 1 ? "1 start page" : `${config.startUrls.length} start pages`}${config.useProxy ? ", using the proxy" : ""}.`);
  return {
    studioId: run.studioId,
    supplierId: run.supplierId,
    startedAt: run.startedAt.toISOString(),
    useProxy: config.useProxy,
    maxProducts: config.maxProducts,
    robots,
    tasks: config.startUrls.map((url): ScrapeTask => (config.tier === "html_ai" ? { type: "ai", url } : { type: "shopify", startUrl: url, page: 1 })),
  };
}

async function get(runId: string, plan: ScrapePlan, url: string, accept?: string) {
  const origin = new URL(url).origin;
  if (!allowedByRobots(plan.robots[origin] ?? "", url)) throw new PermanentScrapeError(`The site's robots rules do not allow reading ${new URL(url).pathname}.`);
  const page = await fetchSupplierPage(url, { useProxy: plan.useProxy, accept });
  await record(runId, `Read ${new URL(url).pathname}${new URL(url).search}`, { pagesFetched: 1, proxyRequests: page.viaProxy ? 1 : 0 });
  return page;
}

async function save(runId: string, plan: ScrapePlan, found: Awaited<ReturnType<typeof parseJsonLdProducts>>) {
  const counts = await upsertProducts(plan.studioId, plan.supplierId, found, "scrape");
  await record(runId, `Saved ${counts.seen} products (${counts.created} new, ${counts.pricesChanged} price changes).`, { productsSeen: counts.seen, productsNew: counts.created, pricesChanged: counts.pricesChanged });
  return counts.seen;
}

// remaining is how many more products this run may save before it reaches the supplier's cap.
export async function processTask(runId: string, plan: ScrapePlan, task: ScrapeTask, remaining: number): Promise<TaskResult> {
  try {
    if (task.type === "shopify") {
      const origin = new URL(task.startUrl).origin;
      let products: ReturnType<typeof parseShopifyProducts> = [];
      try {
        const page = await get(runId, plan, shopifyFeedUrl(task.startUrl, task.page), "application/json");
        products = parseShopifyProducts(JSON.parse(page.text), origin);
      } catch (error) {
        if (error instanceof PermanentScrapeError) throw error;
        // Not a Shopify store, or the feed is closed. Try the sitemap and page data instead.
        if (task.page === 1 && (error instanceof SyntaxError || (error instanceof FetchStatusError && error.status < 500))) {
          await record(runId, "No product feed found. Looking for a sitemap instead.");
          return { seen: 0, newTasks: [{ type: "sitemap", url: `${origin}/sitemap.xml`, depth: 0 }] };
        }
        throw error;
      }
      if (!products.length) {
        if (task.page === 1) {
          await record(runId, "The product feed was empty. Looking for a sitemap instead.");
          return { seen: 0, newTasks: [{ type: "sitemap", url: `${origin}/sitemap.xml`, depth: 0 }] };
        }
        return { seen: 0, newTasks: [] };
      }
      const seen = await save(runId, plan, products.slice(0, remaining));
      // A full page means there may be more. The run's cap decides whether the next page is fetched.
      return { seen, newTasks: products.length >= SHOPIFY_PAGE_SIZE || products.length > remaining ? [{ ...task, page: task.page + 1 }] : [] };
    }

    if (task.type === "sitemap") {
      const map = parseSitemap((await get(runId, plan, task.url, "application/xml,text/xml")).text);
      if (map.sitemaps.length && task.depth < 2) {
        // Prefer sitemaps that are clearly about products.
        const ordered = [...map.sitemaps].sort((a, b) => Number(/product/i.test(b)) - Number(/product/i.test(a))).slice(0, 5);
        return { seen: 0, newTasks: ordered.map((url) => ({ type: "sitemap", url, depth: task.depth + 1 })) };
      }
      const origin = new URL(task.url).origin;
      const urls = map.urls.filter((u) => u.startsWith(origin) && looksLikeProductUrl(u)).slice(0, plan.maxProducts);
      await record(runId, `Found ${urls.length} product pages in the sitemap.`);
      const batches: ScrapeTask[] = [];
      for (let i = 0; i < urls.length; i += PAGE_BATCH) batches.push({ type: "pages", urls: urls.slice(i, i + PAGE_BATCH) });
      return { seen: 0, newTasks: batches };
    }

    if (task.type === "pages") {
      const found = [];
      for (const url of task.urls) {
        try {
          found.push(...parseJsonLdProducts((await get(runId, plan, url, "text/html")).text, url).slice(0, 1));
        } catch (error) {
          if (error instanceof FetchStatusError && error.status >= 500) throw error;
          await record(runId, `Skipped ${new URL(url).pathname}: ${error instanceof Error ? error.message : "could not be read"}`);
        }
        await wait(400);
      }
      return { seen: found.length ? await save(runId, plan, found.slice(0, remaining)) : 0, newTasks: [] };
    }

    const page = await get(runId, plan, task.url, "text/html");
    const structured = parseJsonLdProducts(page.text, page.url);
    const found = structured.length > 1 ? structured : await extractProductsFromPage(page.text, page.url);
    if (!found.length) await record(runId, `No products were found on ${new URL(task.url).pathname}.`);
    return { seen: found.length ? await save(runId, plan, found.slice(0, remaining)) : 0, newTasks: [] };
  } catch (error) {
    // 4xx answers and blocked addresses will not change on a retry.
    if (error instanceof FetchStatusError && error.status >= 400 && error.status < 500 && error.status !== 429) throw new PermanentScrapeError(error.message);
    if (error instanceof FetchBlockedError && !(error instanceof FetchStatusError)) throw new PermanentScrapeError(error.message);
    throw error;
  }
}

export async function noteTaskFailure(runId: string, task: ScrapeTask, message: string) {
  const where = task.type === "shopify" ? `product feed page ${task.page}` : task.type === "pages" ? `${task.urls.length} product pages` : new URL(task.url).pathname;
  await record(runId, `Could not finish ${where}: ${message}`);
}

export async function finishRun(runId: string, plan: ScrapePlan, outcome: { failures: number; capped: boolean; seen: number }) {
  // Only a complete, clean run is trusted to say a product has gone.
  let discontinued = 0;
  if (!outcome.failures && !outcome.capped && outcome.seen > 0) discontinued = await markDiscontinued(plan.studioId, plan.supplierId, new Date(plan.startedAt));

  // Style matching vectors for anything new or reworded. Leftovers are picked up by the next run.
  let embedded = 0;
  try {
    for (let i = 0; i < 5; i++) {
      const done = await embedMissingProducts(plan.studioId, plan.supplierId, 100);
      embedded += done;
      if (done < 100) break;
    }
  } catch (error) {
    console.error("Product embedding failed", error);
  }

  const status = outcome.seen === 0 ? "failed" : outcome.failures || outcome.capped ? "partial" : "succeeded";
  const summary = [
    outcome.capped ? `Stopped at the limit of ${plan.maxProducts} products. Raise the limit in the import settings to bring in more.` : null,
    outcome.failures ? `${outcome.failures === 1 ? "1 part" : `${outcome.failures} parts`} of the site could not be read.` : null,
    outcome.seen === 0 ? "No products were found. Check the start page, or try the other import method." : null,
  ]
    .filter(Boolean)
    .join(" ");
  await db
    .update(scrapeRuns)
    .set({ status, discontinued, finishedAt: new Date(), error: summary || null })
    .where(and(eq(scrapeRuns.id, runId)));
  await record(runId, `Finished. ${discontinued} marked discontinued, ${embedded} prepared for style matching.`);
}
