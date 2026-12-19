// Fills in the search columns stored on every product (search words, product codes, price range, option count and
// when an option last changed) for products saved before those columns existed. Safe to run more than once, and
// while the app is running: each product is worked out from its own options, in batches of 500.
// Run after the fast search migration and before that code serves searches:
//   pnpm tsx scripts/backfill-catalogue-search.ts
import { config } from "dotenv";

config({ path: ".env.local" });

async function main() {
  const { db } = await import("../lib/db");
  const { products } = await import("../lib/db/schema");
  const { refreshProductRollups } = await import("../lib/catalogue/rollups");
  const { asc, gt, sql } = await import("drizzle-orm");

  const started = Date.now();
  let after = "00000000-0000-0000-0000-000000000000";
  let done = 0;
  for (;;) {
    const batch = await db.select({ id: products.id }).from(products).where(gt(products.id, after)).orderBy(asc(products.id)).limit(500);
    if (!batch.length) break;
    await refreshProductRollups(batch.map((r) => r.id));
    done += batch.length;
    after = batch.at(-1)!.id;
    process.stdout.write(`\r${done.toLocaleString("en-AU")} products`);
  }
  const [check] = await db.execute<{ missing: number }>(
    sql`select count(*)::int as missing from products p where p.search_text is null or (p.min_retail_cents is null and exists (select 1 from product_variants v where v.product_id = p.id and v.retail_cents is not null))`,
  ).then((r) => r.rows);
  console.log(`\nDone in ${Math.round((Date.now() - started) / 1000)}s. Products still missing figures: ${check?.missing ?? "unknown"}.`);
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(error);
    process.exit(1);
  },
);
