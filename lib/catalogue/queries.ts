import "server-only";
import { and, asc, count, desc, eq, ilike, inArray, isNotNull, isNull, max, min, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/lib/db";
import type { SortKey } from "./search-query";
import { priceSnapshots, pricingRules, products, productVariants, scrapeConfigs, scrapeRuns, supplierCredentials, suppliers } from "@/lib/db/schema";

// Every query takes the studio id and filters on it.

export function listSuppliers(studioId: string) {
  return db
    .select({ supplier: suppliers, productCount: count(products.id) })
    .from(suppliers)
    .leftJoin(products, eq(products.supplierId, suppliers.id))
    .where(eq(suppliers.studioId, studioId))
    .groupBy(suppliers.id)
    .orderBy(asc(suppliers.name));
}

export async function getSupplier(studioId: string, id: string) {
  const rows = await db.select().from(suppliers).where(and(eq(suppliers.studioId, studioId), eq(suppliers.id, id))).limit(1);
  return rows[0] ?? null;
}

export function listRules(studioId: string, supplierId: string) {
  return db
    .select()
    .from(pricingRules)
    .where(and(eq(pricingRules.studioId, studioId), eq(pricingRules.supplierId, supplierId)))
    .orderBy(asc(pricingRules.matchType), asc(pricingRules.matchValue));
}

export async function getScrapeConfig(studioId: string, supplierId: string) {
  const rows = await db.select().from(scrapeConfigs).where(and(eq(scrapeConfigs.studioId, studioId), eq(scrapeConfigs.supplierId, supplierId))).limit(1);
  return rows[0] ?? null;
}

// Says whether a login is saved, without ever reading it back.
export async function getCredentialSummary(studioId: string, supplierId: string) {
  const rows = await db
    .select({ loginUrl: supplierCredentials.loginUrl, updatedAt: supplierCredentials.updatedAt })
    .from(supplierCredentials)
    .where(and(eq(supplierCredentials.studioId, studioId), eq(supplierCredentials.supplierId, supplierId)))
    .limit(1);
  return rows[0] ?? null;
}

export function listRuns(studioId: string, supplierId: string, limit = 8) {
  return db
    .select()
    .from(scrapeRuns)
    .where(and(eq(scrapeRuns.studioId, studioId), eq(scrapeRuns.supplierId, supplierId)))
    .orderBy(desc(scrapeRuns.startedAt))
    .limit(limit);
}

// An import that has made no progress for a long time has stopped. Mark it failed so a new one can start.
export async function closeStalledRuns(studioId: string, supplierId: string) {
  await db
    .update(scrapeRuns)
    .set({ status: "failed", error: "This import stopped responding and was closed. Start it again.", finishedAt: new Date() })
    .where(and(eq(scrapeRuns.studioId, studioId), eq(scrapeRuns.supplierId, supplierId), inArray(scrapeRuns.status, ["queued", "running"]), sql`${scrapeRuns.startedAt} < now() - interval '3 hours'`));
}

export async function hasActiveRun(studioId: string, supplierId: string) {
  await closeStalledRuns(studioId, supplierId);
  const rows = await db
    .select({ id: scrapeRuns.id })
    .from(scrapeRuns)
    .where(and(eq(scrapeRuns.studioId, studioId), eq(scrapeRuns.supplierId, supplierId), inArray(scrapeRuns.status, ["queued", "running"])))
    .limit(1);
  return rows.length > 0;
}

export const CATALOGUE_PAGE_SIZE = 48;

export type CatalogueFilter = {
  q?: string;
  supplierId?: string;
  productType?: string;
  status?: "current" | "discontinued";
  colour?: string;
  material?: string;
  minCents?: number | null;
  maxCents?: number | null;
  sort?: SortKey;
  page?: number;
};

const like = (term: string) => `%${term.replace(/[%_\\]/g, "\\$&")}%`;

// The lowest retail price across a product's options, which is the price the catalogue shows.
export const lowestRetail = sql<number | null>`(select min(v.retail_cents) from ${productVariants} v where v.product_id = ${products.id})`;

// Filters shared by the plain list and smart search: supplier, type, colour, material, price range and current or discontinued.
export function catalogueConditions(studioId: string, filter: Omit<CatalogueFilter, "q" | "page" | "productType">) {
  const colour = filter.colour?.trim();
  const material = filter.material?.trim();
  return and(
    eq(products.studioId, studioId),
    filter.supplierId ? eq(products.supplierId, filter.supplierId) : undefined,
    filter.status === "discontinued" ? isNotNull(products.discontinuedAt) : isNull(products.discontinuedAt),
    colour ? ilike(products.colour, like(colour)) : undefined,
    material ? ilike(products.materials, like(material)) : undefined,
    filter.minCents != null ? sql`${lowestRetail} >= ${filter.minCents}` : undefined,
    filter.maxCents != null ? sql`${lowestRetail} <= ${filter.maxCents}` : undefined,
  );
}

// What a catalogue card shows. Products are joined to their options for the price range.
export function loadProductCards(where: SQL | undefined) {
  return db
    .select({
      id: products.id,
      name: products.name,
      brand: products.brand,
      category: products.category,
      productType: products.productType,
      imageUrl: products.imageUrl,
      imageBlobPathname: products.imageBlobPathname,
      supplierId: products.supplierId,
      supplierName: suppliers.name,
      supplierDiscountBps: suppliers.defaultDiscountBps,
      discontinuedAt: products.discontinuedAt,
      minRetailCents: min(productVariants.retailCents),
      maxRetailCents: max(productVariants.retailCents),
      minTradeCents: min(productVariants.tradeCents),
      variantCount: count(productVariants.id),
    })
    .from(products)
    .innerJoin(suppliers, eq(products.supplierId, suppliers.id))
    .leftJoin(productVariants, eq(productVariants.productId, products.id))
    .where(where)
    .groupBy(products.id, suppliers.id);
}

export type ProductCard = Awaited<ReturnType<typeof loadProductCards>>[number];

export async function listProducts(studioId: string, filter: CatalogueFilter) {
  const term = filter.q?.trim();
  const where = and(
    catalogueConditions(studioId, filter),
    filter.productType ? eq(products.productType, filter.productType) : undefined,
    term
      ? or(
          ilike(products.name, like(term)),
          ilike(products.brand, like(term)),
          sql`exists (select 1 from ${productVariants} v where v.product_id = ${products.id} and v.sku ilike ${like(term)})`,
        )
      : undefined,
  );
  const page = Math.max(1, filter.page ?? 1);
  const [rows, [{ total }]] = await Promise.all([
    loadProductCards(where)
      .orderBy(
        ...(filter.sort === "price_asc"
          ? [sql`min(${productVariants.retailCents}) asc nulls last`]
          : filter.sort === "price_desc"
            ? [sql`min(${productVariants.retailCents}) desc nulls last`]
            : filter.sort === "newest"
              ? [desc(products.createdAt)]
              : []),
        asc(products.name),
      )
      .limit(CATALOGUE_PAGE_SIZE)
      .offset((page - 1) * CATALOGUE_PAGE_SIZE),
    db.select({ total: count() }).from(products).where(where),
  ]);
  return { rows, total, page, pages: Math.max(1, Math.ceil(total / CATALOGUE_PAGE_SIZE)) };
}

// The product types the catalogue holds, as described from the photos, for the filter.
export async function listProductTypes(studioId: string) {
  const rows = await db.selectDistinct({ type: products.productType }).from(products).where(and(eq(products.studioId, studioId), isNotNull(products.productType)));
  return rows.map((r) => r.type!).filter(Boolean);
}

export async function allRules(studioId: string) {
  return db.select().from(pricingRules).where(eq(pricingRules.studioId, studioId));
}

export async function getProduct(studioId: string, id: string) {
  const rows = await db
    .select({ product: products, supplier: suppliers })
    .from(products)
    .innerJoin(suppliers, eq(products.supplierId, suppliers.id))
    .where(and(eq(products.studioId, studioId), eq(products.id, id)))
    .limit(1);
  if (!rows[0]) return null;
  const variants = await db.select().from(productVariants).where(and(eq(productVariants.studioId, studioId), eq(productVariants.productId, id))).orderBy(asc(productVariants.name));
  const history = variants.length
    ? await db
        .select()
        .from(priceSnapshots)
        .where(and(eq(priceSnapshots.studioId, studioId), inArray(priceSnapshots.variantId, variants.map((v) => v.id))))
        .orderBy(desc(priceSnapshots.capturedAt))
        .limit(40)
    : [];
  return { ...rows[0], variants, history };
}

export async function countSupplierProducts(studioId: string, supplierId: string) {
  const [row] = await db.select({ n: count() }).from(products).where(and(eq(products.studioId, studioId), eq(products.supplierId, supplierId)));
  return Number(row?.n ?? 0);
}
