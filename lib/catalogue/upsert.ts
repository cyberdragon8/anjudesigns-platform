import "server-only";
import { and, eq, inArray, isNull, lt, sql } from "drizzle-orm";
import { embedMany } from "ai";
import { aiMocked, models } from "@/lib/ai/models";
import { db } from "@/lib/db";
import { EMBEDDING_DIMENSIONS, priceSnapshots, products, productVariants } from "@/lib/db/schema";
import type { ScrapedProduct } from "@/lib/scraping/types";

type Source = "manual" | "csv" | "scrape";
export type UpsertCounts = { seen: number; created: number; pricesChanged: number };

// Saves a batch of products for one supplier. Existing products are matched on the supplier's own id,
// so running the same import twice changes nothing. Every price change is recorded in price history.
export async function upsertProducts(studioId: string, supplierId: string, incoming: ScrapedProduct[], source: Source): Promise<UpsertCounts> {
  const counts: UpsertCounts = { seen: 0, created: 0, pricesChanged: 0 };
  // Later entries win if a page lists the same product twice.
  const batch = [...new Map(incoming.map((p) => [p.externalId, p])).values()];
  if (!batch.length) return counts;
  const now = new Date();

  const existing = await db
    .select()
    .from(products)
    .where(and(eq(products.studioId, studioId), eq(products.supplierId, supplierId), inArray(products.externalId, batch.map((p) => p.externalId))));
  const byExternal = new Map(existing.map((p) => [p.externalId, p]));
  const existingVariants = existing.length
    ? await db.select().from(productVariants).where(and(eq(productVariants.studioId, studioId), inArray(productVariants.productId, existing.map((p) => p.id))))
    : [];

  for (const item of batch) {
    counts.seen++;
    const details = { name: item.name, brand: item.brand, category: item.category, description: item.description, url: item.url, imageUrl: item.imageUrl, ...(item.extras ?? {}) };
    let current = byExternal.get(item.externalId);

    if (!current) {
      [current] = await db
        .insert(products)
        .values({ studioId, supplierId, externalId: item.externalId, source, lastSeenAt: now, ...details })
        .returning();
      counts.created++;
    } else {
      const textChanged = current.name !== item.name || current.brand !== item.brand || current.category !== item.category || current.description !== item.description;
      if (textChanged || item.extras || current.url !== item.url || current.imageUrl !== item.imageUrl || current.discontinuedAt) {
        // The embedding is cleared when the wording changes so it is rebuilt.
        await db
          .update(products)
          .set({ ...details, discontinuedAt: null, updatedAt: now, ...(textChanged || item.extras ? { embedding: null } : {}) })
          .where(eq(products.id, current.id));
      }
    }

    const known = new Map(existingVariants.filter((v) => v.productId === current!.id).map((v) => [v.externalId, v]));
    for (const variant of item.variants) {
      const before = known.get(variant.externalId);
      // A scrape never wipes a trade price that was entered by hand.
      const tradeCents = variant.tradeCents ?? before?.tradeCents ?? null;
      if (!before) {
        const [row] = await db
          .insert(productVariants)
          .values({ studioId, productId: current.id, externalId: variant.externalId, sku: variant.sku, name: variant.name, retailCents: variant.retailCents, tradeCents, available: variant.available })
          .onConflictDoNothing()
          .returning({ id: productVariants.id });
        if (row && (variant.retailCents != null || tradeCents != null)) await db.insert(priceSnapshots).values({ studioId, variantId: row.id, retailCents: variant.retailCents, tradeCents, source });
        continue;
      }
      const priceChanged = before.retailCents !== variant.retailCents || before.tradeCents !== tradeCents;
      if (priceChanged || before.available !== variant.available || before.sku !== variant.sku || before.name !== variant.name) {
        await db.update(productVariants).set({ sku: variant.sku, name: variant.name, retailCents: variant.retailCents, tradeCents, available: variant.available, updatedAt: now }).where(eq(productVariants.id, before.id));
      }
      if (priceChanged) {
        await db.insert(priceSnapshots).values({ studioId, variantId: before.id, retailCents: variant.retailCents, tradeCents, source });
        counts.pricesChanged++;
      }
    }
  }

  await db
    .update(products)
    .set({ lastSeenAt: now })
    .where(and(eq(products.studioId, studioId), eq(products.supplierId, supplierId), inArray(products.externalId, batch.map((p) => p.externalId))));
  return counts;
}

// After a complete scrape, anything the supplier no longer lists is marked discontinued (never deleted,
// because it may already be on a project).
export async function markDiscontinued(studioId: string, supplierId: string, runStartedAt: Date): Promise<number> {
  const rows = await db
    .update(products)
    .set({ discontinuedAt: new Date() })
    .where(and(eq(products.studioId, studioId), eq(products.supplierId, supplierId), eq(products.source, "scrape"), isNull(products.discontinuedAt), lt(products.lastSeenAt, runStartedAt)))
    .returning({ id: products.id });
  return rows.length;
}

export const productText = (p: { name: string; brand: string | null; category: string | null; description: string | null; materials: string | null; colour: string | null }) =>
  [p.name, p.brand && `Brand: ${p.brand}`, p.category && `Category: ${p.category}`, p.materials && `Materials: ${p.materials}`, p.colour && `Colour: ${p.colour}`, p.description?.slice(0, 1500)].filter(Boolean).join("\n");

// Builds style matching vectors for products that do not have one yet. Returns how many were done.
export async function embedMissingProducts(studioId: string, supplierId: string | null, limit = 100): Promise<number> {
  const rows = await db
    .select({ id: products.id, name: products.name, brand: products.brand, category: products.category, description: products.description, materials: products.materials, colour: products.colour })
    .from(products)
    .where(and(eq(products.studioId, studioId), isNull(products.embedding), supplierId ? eq(products.supplierId, supplierId) : sql`true`))
    .limit(limit);
  if (!rows.length) return 0;
  const embeddings = aiMocked()
    ? rows.map((_, i) => Array.from({ length: EMBEDDING_DIMENSIONS }, (__, j) => (j === i % EMBEDDING_DIMENSIONS ? 1 : 0)))
    : (await embedMany({ model: models.embedding, values: rows.map(productText) })).embeddings;
  for (const [i, row] of rows.entries()) await db.update(products).set({ embedding: embeddings[i] }).where(eq(products.id, row.id));
  return rows.length;
}
