import "server-only";
import { and, asc, cosineDistance, eq, ilike, inArray, isNotNull, ne, or, sql, type SQL } from "drizzle-orm";
import { embedText } from "@/lib/ai/embed";
import { aiMocked } from "@/lib/ai/models";
import { db } from "@/lib/db";
import { products, productVariants, suppliers } from "@/lib/db/schema";
import { productTypeName } from "./product-types";
import { allRules, CATALOGUE_PAGE_SIZE, catalogueConditions, lastUpdated, loadProductCards, lowestRetail, lowestTrade, marginBpsOf, type CatalogueFilter, type ProductCard } from "./queries";
import { combinePriceLimits, combineSizeLimits, noSize, parseSearchQuery, rankResults, sortResults, type ParsedQuery, type Shape, type SizeLimits } from "./search-query";

// Smart search for the catalogue and the command palette. A search like "oat boucle armchair under 2k" is read
// into a price limit, a product type and the words left over. The words are matched by meaning against each
// product's look (from its photo) and by plain text against its name, brand and description, and the two are blended.

const like = (term: string) => `%${term.replace(/[%_\\]/g, "\\$&")}%`;

// Recent searches keep their vector for a few minutes, so paging and typing do not embed the same words again.
const VECTOR_TTL_MS = 10 * 60 * 1000;
const VECTOR_CACHE_MAX = 200;
const vectorCache = new Map<string, { vector: number[]; at: number }>();

async function queryVector(text: string): Promise<number[] | null> {
  const key = text.trim().toLowerCase();
  if (!key || aiMocked()) return null;
  const hit = vectorCache.get(key);
  if (hit && Date.now() - hit.at < VECTOR_TTL_MS) return hit.vector;
  try {
    const vector = await embedText(key);
    if (vectorCache.size >= VECTOR_CACHE_MAX) vectorCache.delete(vectorCache.keys().next().value!);
    vectorCache.set(key, { vector, at: Date.now() });
    return vector;
  } catch (error) {
    // Search still works on words alone.
    console.error("Embedding a search failed", error instanceof Error ? error.message : error);
    return null;
  }
}

// How many products each half of the search reads before ranking.
const TEXT_CANDIDATES = 500;
const LOOK_CANDIDATES = 120;

export type SmartSearchResult = { rows: ProductCard[]; total: number; page: number; pages: number; parsed: ParsedQuery; minCents: number | null; maxCents: number | null; shape: Shape | null; size: SizeLimits };

export async function smartSearch(studioId: string, filter: CatalogueFilter & { q: string }, defaultPageSize = CATALOGUE_PAGE_SIZE): Promise<SmartSearchResult> {
  const pageSize = filter.pageSize ?? defaultPageSize;
  const parsed = parseSearchQuery(filter.q);
  const { minCents, maxCents } = combinePriceLimits(parsed, { minCents: filter.minCents ?? null, maxCents: filter.maxCents ?? null });
  // Sizes typed in the words and in the size fields both apply. A shape chosen in the filter wins over one in the words.
  const size = combineSizeLimits(parsed.size, filter.size ?? noSize());
  const shape = filter.shape ?? parsed.shape;
  // A type chosen in the filter wins over one named in the words.
  const types = filter.productType ? [filter.productType] : parsed.types;
  const page = Math.max(1, filter.page ?? 1);

  const base = and(
    catalogueConditions(studioId, { ...filter, minCents, maxCents, shape, size }),
    eq(suppliers.active, true),
    sql`exists (select 1 from ${productVariants} v where v.product_id = ${products.id} and v.retail_cents is not null)`,
    // Products not yet described from their photo are matched on their name or category instead.
    types.length
      ? or(
          inArray(products.productType, types),
          ...types.flatMap((t) => [ilike(products.name, like(productTypeName(t))), ilike(products.category, like(productTypeName(t)))]),
        )
      : undefined,
  );

  const skuMatch = parsed.raw.length >= 2 ? sql<boolean>`exists (select 1 from ${productVariants} v where v.product_id = ${products.id} and v.sku ilike ${like(parsed.raw)})` : sql<boolean>`false`;
  const wordMatch = parsed.words.length
    ? and(
        ...parsed.words.map((w) =>
          or(ilike(products.name, like(w)), ilike(products.brand, like(w)), ilike(products.lookDescription, like(w)), ilike(products.colour, like(w)), ilike(products.materials, like(w)), ilike(products.category, like(w))),
        ),
      )
    : undefined;

  const vector = parsed.semantic ? await queryVector(parsed.semantic) : null;
  const distance = vector ? sql<number | null>`${cosineDistance(products.lookEmbedding, vector)}` : sql<number | null>`null::float8`;
  const fields = {
    id: products.id,
    name: products.name,
    brand: products.brand,
    lookDescription: products.lookDescription,
    colour: products.colour,
    materials: products.materials,
    category: products.category,
    skuMatch,
    distance,
    typeMatch: types.length ? sql<boolean>`coalesce(${inArray(products.productType, types)}, false)` : sql<boolean>`false`,
    price: lowestRetail,
    createdAt: products.createdAt,
    // For the other sort orders.
    updatedAt: lastUpdated,
    supplierName: suppliers.name,
    supplierId: products.supplierId,
    supplierDiscountBps: suppliers.defaultDiscountBps,
    minTradeCents: lowestTrade,
  };
  const select = (where: SQL | undefined, limit: number, byLook: boolean) =>
    db
      .select(fields)
      .from(products)
      .innerJoin(suppliers, eq(products.supplierId, suppliers.id))
      .where(where)
      // Products of the named type are read first, so a broad search like "bed" never cuts off the beds.
      .orderBy(...(types.length ? [sql`${fields.typeMatch} desc`] : []), ...(byLook ? [sql`${distance} asc nulls last`] : []), asc(products.name))
      .limit(limit);

  const [byText, byLook] = await Promise.all([
    select(and(base, parsed.words.length ? or(wordMatch, skuMatch) : undefined), TEXT_CANDIDATES, Boolean(vector)),
    vector ? select(and(base, isNotNull(products.lookEmbedding)), LOOK_CANDIDATES, true) : Promise.resolve([]),
  ]);

  const merged = new Map<string, (typeof byText)[number]>();
  for (const row of [...byText, ...byLook]) merged.set(row.id, { ...row, skuMatch: Boolean(row.skuMatch), typeMatch: Boolean(row.typeMatch), price: row.price == null ? null : Number(row.price), distance: row.distance == null ? null : Number(row.distance) });
  const sort = filter.sort ?? "best";
  // Margin follows the discount rules, so it is worked out here for the products found, by the same sums as the cards.
  const rules = sort === "margin" ? await allRules(studioId) : [];
  const scored = rankResults([...merged.values()], parsed.words, parsed.words.join(" "));
  const ranked = sortResults(sort === "margin" ? scored.map((r) => ({ ...r, marginBps: marginBpsOf({ ...r, minRetailCents: r.price }, rules) })) : scored, sort);

  const total = ranked.length;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const ids = ranked.slice((page - 1) * pageSize, page * pageSize).map((r) => r.id);
  const cards = ids.length ? await loadProductCards(and(eq(products.studioId, studioId), inArray(products.id, ids))) : [];
  const order = new Map(ids.map((id, i) => [id, i]));
  cards.sort((a, b) => order.get(a.id)! - order.get(b.id)!);
  return { rows: cards, total, page, pages, parsed, minCents, maxCents, shape, size };
}

// The products that look most like this one, by the vector made from their photos.
export async function moreLikeThis(studioId: string, productId: string, limit = 8): Promise<ProductCard[]> {
  const [self] = await db
    .select({ vector: products.lookEmbedding })
    .from(products)
    .where(and(eq(products.studioId, studioId), eq(products.id, productId)))
    .limit(1);
  if (!self?.vector) return [];
  const distance = cosineDistance(products.lookEmbedding, self.vector);
  const near = await db
    .select({ id: products.id })
    .from(products)
    .innerJoin(suppliers, eq(products.supplierId, suppliers.id))
    .where(
      and(
        catalogueConditions(studioId, { status: "current" }),
        eq(suppliers.active, true),
        ne(products.id, productId),
        isNotNull(products.lookEmbedding),
        sql`exists (select 1 from ${productVariants} v where v.product_id = ${products.id} and v.retail_cents is not null)`,
      ),
    )
    .orderBy(sql`${distance} asc`, asc(products.name))
    .limit(limit);
  if (!near.length) return [];
  const ids = near.map((r) => r.id);
  const cards = await loadProductCards(and(eq(products.studioId, studioId), inArray(products.id, ids)));
  const order = new Map(ids.map((id, i) => [id, i]));
  return cards.sort((a, b) => order.get(a.id)! - order.get(b.id)!);
}
