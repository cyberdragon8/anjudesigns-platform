import "server-only";
import { and, asc, cosineDistance, eq, inArray, isNotNull, ne, sql, type SQL } from "drizzle-orm";
import { analyseImage, analysisText } from "@/lib/ai/analyse-image";
import { embedText } from "@/lib/ai/embed";
import { catalogueConditions, loadProductCards, sizeConditions, type ProductCard } from "@/lib/catalogue/queries";
import { hasSize, type SizeLimits } from "@/lib/catalogue/search-query";
import { db } from "@/lib/db";
import { EMBEDDING_DIMENSIONS, productFavourites, products, productVariants, suppliers } from "@/lib/db/schema";
import { photoAttributes, pickSubstitutes, substitutePriceRange, whyItMatches, type LookAttributes, type SubstituteTarget } from "./similar";

// Find Similar: the closest products in the studio's own catalogue to a product or a photo, by the look vectors
// made at import time. Every query is limited to the studio. No AI is called per result.

export type SimilarFilter = {
  productType?: string | null;
  supplierId?: string | null;
  minCents?: number | null;
  maxCents?: number | null;
  size?: SizeLimits | null;
  /** Only products with an option the supplier shows as in stock. */
  inStock?: boolean;
  favouritesOnly?: boolean;
};

export type SimilarResult = {
  card: ProductCard;
  /** The lowest priced option that can be bought, which is what Add as an Option adds. */
  variantId: string | null;
  inStock: boolean;
  /** 0 is the same look, 1 is unrelated. Null when there was no vector to compare. */
  distance: number | null;
  why: string;
};

type Source = Pick<LookAttributes, "colour" | "materials" | "styleTags" | "productType" | "name" | "lookDescription">;

const inStockSql = sql<boolean>`exists (select 1 from ${productVariants} v where v.product_id = ${products.id} and v.retail_cents is not null and v.available)`;
const favouriteSql = sql<boolean>`exists (select 1 from ${productFavourites} f where f.product_id = ${products.id} and f.studio_id = ${products.studioId})`;

async function nearest(studioId: string, input: { vector: number[] | null; column: "look" | "text"; excludeId: string | null; source: Source; filter: SimilarFilter; limit: number }): Promise<SimilarResult[]> {
  const { vector, filter, source } = input;
  const column = input.column === "look" ? products.lookEmbedding : products.embedding;
  const distance = vector ? sql<number | null>`${cosineDistance(column, vector)}` : sql<number | null>`null::float8`;
  // Left out when the kind of piece is not known: the database refuses a fixed value to sort by.
  const sameType = source.productType ? sql<boolean>`coalesce(${products.productType} = ${source.productType}, false)` : null;
  const where: SQL | undefined = and(
    catalogueConditions(studioId, { status: "current", supplierId: filter.supplierId ?? undefined, minCents: filter.minCents ?? null, maxCents: filter.maxCents ?? null }),
    eq(suppliers.active, true),
    input.excludeId ? ne(products.id, input.excludeId) : undefined,
    filter.productType ? eq(products.productType, filter.productType) : undefined,
    filter.size && hasSize(filter.size) ? sizeConditions(filter.size) : undefined,
    filter.inStock ? inStockSql : sql`exists (select 1 from ${productVariants} v where v.product_id = ${products.id} and v.retail_cents is not null)`,
    filter.favouritesOnly ? favouriteSql : undefined,
    // With a vector, only products that have one can be compared. Without, the same kind of piece is the best there is.
    vector ? isNotNull(column) : source.productType ? eq(products.productType, source.productType) : undefined,
  );
  const rows = await db
    .select({ id: products.id, name: products.name, productType: products.productType, colour: products.colour, materials: products.materials, styleTags: products.styleTags, lookDescription: products.lookDescription, widthMm: products.widthMm, depthMm: products.depthMm, distance, inStock: inStockSql })
    .from(products)
    .innerJoin(suppliers, eq(products.supplierId, suppliers.id))
    .where(where)
    // Ties in distance, which are common with few products, put the same kind of piece first.
    .orderBy(...(vector ? [sql`${distance} asc`] : []), ...(sameType ? [sql`${sameType} desc`] : []), asc(products.name))
    .limit(input.limit);
  if (!rows.length) return [];

  const ids = rows.map((r) => r.id);
  const [cards, variants] = await Promise.all([
    loadProductCards(and(eq(products.studioId, studioId), inArray(products.id, ids))),
    db
      .select({ id: productVariants.id, productId: productVariants.productId, available: productVariants.available })
      .from(productVariants)
      .where(and(eq(productVariants.studioId, studioId), inArray(productVariants.productId, ids), isNotNull(productVariants.retailCents)))
      .orderBy(asc(productVariants.retailCents)),
  ]);
  const byId = new Map(cards.map((c) => [c.id, c]));
  // The cheapest option in stock, or failing that the cheapest option.
  const variantFor = new Map<string, string>();
  for (const v of variants.filter((v) => v.available)) if (!variantFor.has(v.productId)) variantFor.set(v.productId, v.id);
  for (const v of variants) if (!variantFor.has(v.productId)) variantFor.set(v.productId, v.id);

  return rows.flatMap((r) => {
    const card = byId.get(r.id);
    if (!card) return [];
    return [{ card, variantId: variantFor.get(r.id) ?? null, inStock: Boolean(r.inStock), distance: r.distance == null ? null : Number(r.distance), why: whyItMatches(source, r) }];
  });
}

export type SimilarSource = { id: string; name: string; productType: string | null; described: boolean };

/** The closest products to one in the catalogue. Null when the product is not the studio's. */
export async function similarToProduct(studioId: string, productId: string, filter: SimilarFilter = {}, limit = 24): Promise<{ source: SimilarSource; results: SimilarResult[] } | null> {
  const [self] = await db
    .select({ id: products.id, name: products.name, productType: products.productType, colour: products.colour, materials: products.materials, styleTags: products.styleTags, lookDescription: products.lookDescription, look: products.lookEmbedding, text: products.embedding })
    .from(products)
    .where(and(eq(products.studioId, studioId), eq(products.id, productId)))
    .limit(1);
  if (!self) return null;
  // The look vector from the photo is preferred. A product not yet described falls back to its wording.
  const column = self.look ? "look" : "text";
  const results = await nearest(studioId, { vector: self.look ?? self.text ?? null, column, excludeId: self.id, source: self, filter, limit });
  return { source: { id: self.id, name: self.name, productType: self.productType, described: Boolean(self.look) }, results };
}

export type PhotoRead = { vector: number[]; source: Source; summary: string };

/**
 * Looks at an uploaded photo once and returns its vector and what was read from it. The photo itself is not
 * stored. The caller keeps the vector, so changing a filter does not look at the photo again.
 */
export async function readPhoto(image: Buffer, contentType: string): Promise<PhotoRead> {
  const analysis = await analyseImage(image, contentType, "inspiration");
  const vector = await embedText(analysisText(analysis));
  return { vector, source: photoAttributes(analysis), summary: analysis.description };
}

export const isVector = (value: unknown): value is number[] => Array.isArray(value) && value.length === EMBEDDING_DIMENSIONS && value.every((n) => typeof n === "number" && Number.isFinite(n));

/** The closest products to a photo that has already been read. */
export function similarToVector(studioId: string, vector: number[], source: Source, filter: SimilarFilter = {}, limit = 24): Promise<SimilarResult[]> {
  return nearest(studioId, { vector, column: "look", excludeId: null, source, filter, limit });
}

/**
 * Up to three products that could stand in for one that can no longer be bought: the closest looks that are in
 * stock, within 15 percent of its price and of a similar size.
 */
export async function findSubstitutes(studioId: string, target: SubstituteTarget, count = 3): Promise<SimilarResult[]> {
  const price = substitutePriceRange(target.priceCents);
  const found = await similarToProduct(studioId, target.productId, { inStock: true, minCents: price?.minCents ?? null, maxCents: price?.maxCents ?? null }, 40);
  if (!found) return [];
  const picked = pickSubstitutes(
    target,
    found.results.map((r) => ({ productId: r.card.id, priceCents: r.card.minRetailCents, widthMm: r.card.widthMm, depthMm: r.card.depthMm, heightMm: r.card.heightMm, inStock: r.inStock, discontinued: Boolean(r.card.discontinuedAt), distance: r.distance, result: r })),
    count,
  );
  return picked.map((p) => p.result);
}
