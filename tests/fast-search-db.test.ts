import { config } from "dotenv";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
config({ path: ".env.local", quiet: true });

// Checks that the catalogue finds exactly the same products, in the same order, from the figures stored on each
// product as it did from the options table. Runs against the real database, in a throwaway studio that is removed
// afterwards, so it is skipped unless CATALOGUE_DB_TEST=1 and needs the fast search migration to have run:
//   CATALOGUE_DB_TEST=1 pnpm vitest run tests/fast-search-db.test.ts
// With CATALOGUE_COMPARE_STUDIO=<studio id> it also compares real searches in that studio, reading only.

const enabled = process.env.CATALOGUE_DB_TEST === "1";
const SLUG = "e2e-fast-search-compare";
const DIMS = 1536;

// A vector pointing mostly one way, so products can be placed nearer or further from a search.
const vectorAt = (i: number, j = (i * 7) % DIMS) => Array.from({ length: DIMS }, (_, k) => (k === i % DIMS ? 1 : k === j ? 0.5 : 0.01));

const words = ["oak", "boucle armchair", "dining table", "black steel chair", "AB-10", "linen sofa under 2k", "round table", "velvet", "lamp", "rug 200x300"];

describe.skipIf(!enabled)("stored catalogue figures match the options table", () => {
  let studioId = "";

  // Loaded lazily, so the file can be collected without a database.
  const load = async () => ({
    db: (await import("@/lib/db")).db,
    schema: await import("@/lib/db/schema"),
    search: await import("@/lib/catalogue/search"),
    queries: await import("@/lib/catalogue/queries"),
    upsert: await import("@/lib/catalogue/upsert"),
    drizzle: await import("drizzle-orm"),
  });

  // Runs the same call with the stored figures and with the options table, and returns both.
  const both = async <T,>(run: () => Promise<T>) => {
    const stored = await run();
    process.env.CATALOGUE_ROLLUPS = "off";
    try {
      return { stored, legacy: await run() };
    } finally {
      delete process.env.CATALOGUE_ROLLUPS;
    }
  };

  beforeAll(async () => {
    const { db, schema, upsert, drizzle } = await load();
    await db.delete(schema.studios).where(drizzle.eq(schema.studios.slug, SLUG));
    const [studio] = await db.insert(schema.studios).values({ name: "E2E Fast Search Compare", slug: SLUG }).returning();
    studioId = studio.id;
    const [supplier] = await db.insert(schema.suppliers).values({ studioId, name: "Compare Supplier", defaultDiscountBps: 3000 }).returning();
    const [quiet] = await db.insert(schema.suppliers).values({ studioId, name: "Inactive Supplier", active: false }).returning();

    const kinds = ["Oak Dining Table", "Boucle Armchair", "Black Steel Dining Chair", "Linen Sofa", "Round Marble Side Table", "Velvet Ottoman", "Brass Floor Lamp", "Wool Rug", "Rattan Pendant", "Walnut Sideboard"];
    const items = Array.from({ length: 40 }, (_, i) => {
      const name = `${kinds[i % kinds.length]} ${i}`;
      return {
        externalId: `cmp-${i}`,
        name,
        brand: i % 3 ? "Northwind" : "Oakleigh",
        category: i % 2 ? "Living" : "Dining",
        description: null,
        url: null,
        imageUrl: null,
        extras: { widthMm: 1000 + i * 37, depthMm: i % 4 ? 900 : 1000 + i * 37, heightMm: 750, materials: i % 5 ? "Timber" : "Steel", colour: i % 2 ? "Natural" : "Black" },
        // Some products have no price, some several options with different prices and codes.
        variants: Array.from({ length: (i % 3) + 1 }, (_, v) => ({ externalId: `v${v}`, sku: `AB-${i}${v}`, name: `Option ${v}`, retailCents: i % 7 === 0 ? null : 50_000 + i * 4_900 + v * 10_000, tradeCents: i % 4 === 0 ? 30_000 + i * 1_000 : null, available: true })),
      };
    });
    await upsert.upsertProducts(studioId, supplier.id, items, "manual");
    await upsert.upsertProducts(studioId, quiet.id, items.slice(0, 5).map((p) => ({ ...p, externalId: `${p.externalId}-q` })), "manual");

    // Looks for most products, so look-alike matching has something to rank.
    const rows = await db.select({ id: schema.products.id, name: schema.products.name }).from(schema.products).where(drizzle.eq(schema.products.studioId, studioId));
    for (const [i, row] of rows.entries()) {
      if (i % 6 === 5) continue;
      await db
        .update(schema.products)
        .set({ lookEmbedding: vectorAt(i), lookDescription: `${row.name.toLowerCase()} with a soft curved look`, productType: row.name.includes("Chair") ? "dining_chair" : row.name.includes("Armchair") ? "armchair" : null })
        .where(drizzle.eq(schema.products.id, row.id));
    }
    // Looks changed outside the import, as describeMissingLooks does, so the stored words are worked out again.
    const { refreshProductRollups } = await import("@/lib/catalogue/rollups");
    await refreshProductRollups(rows.map((r) => r.id));
  }, 120_000);

  afterAll(async () => {
    if (!studioId) return;
    const { db, schema, drizzle } = await load();
    await db.delete(schema.studios).where(drizzle.eq(schema.studios.id, studioId));
  });

  it("finds the same products for every search, by text and blended with a look", async () => {
    const { search } = await load();
    for (const q of words) {
      for (const sort of ["best", "price_asc", "updated", "margin"] as const) {
        for (const vector of [null, vectorAt(3)]) {
          const plan = search.planSearch(studioId, { q, sort, pageSize: 24, status: "current" });
          const { stored, legacy } = await both(() => search.runSearch(plan, vector));
          expect(stored.rows.map((r) => r.id), `${q} by ${sort}${vector ? " with a look" : ""}`).toEqual(legacy.rows.map((r) => r.id));
          expect(stored.total).toBe(legacy.total);
          expect(stored.rows).toEqual(legacy.rows);
        }
      }
    }
  }, 120_000);

  it("lists the same products for each order and filter without words", async () => {
    const { queries } = await load();
    const filters = [
      { sort: "newest" as const },
      { sort: "price_asc" as const },
      { sort: "price_desc" as const },
      { sort: "updated" as const },
      { sort: "margin" as const },
      { sort: "name" as const, minCents: 100_000, maxCents: 200_000 },
      { sort: "newest" as const, updatedRecently: true },
      { sort: "newest" as const, q: "AB-1" },
    ];
    for (const f of filters) {
      const { stored, legacy } = await both(() => queries.listProducts(studioId, { status: "current", pageSize: 24, ...f }));
      expect(stored.rows.map((r) => r.id), JSON.stringify(f)).toEqual(legacy.rows.map((r) => r.id));
      expect(stored.total).toBe(legacy.total);
      expect(stored.rows).toEqual(legacy.rows);
    }
  }, 60_000);

  it.skipIf(!process.env.CATALOGUE_COMPARE_STUDIO)("finds the same products in a real studio", async () => {
    const { search } = await load();
    const real = process.env.CATALOGUE_COMPARE_STUDIO!;
    for (const q of ["oak", "boucle armchair", "dining table under 2k", "black", "round marble coffee table", "linen", "pendant"]) {
      for (const sort of ["best", "price_asc"] as const) {
        const plan = search.planSearch(real, { q, sort, status: "current" });
        const { stored, legacy } = await both(() => search.runSearch(plan, null));
        expect(stored.rows.map((r) => r.id), `${q} by ${sort}`).toEqual(legacy.rows.map((r) => r.id));
        expect(stored.total).toBe(legacy.total);
      }
    }
  }, 120_000);
});
