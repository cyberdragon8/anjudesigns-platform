import { config } from "dotenv";
config({ path: ".env.local" });
async function main() {
  const { db } = await import("../lib/db");
  const s = await import("../lib/db/schema");
  const { eq, sql } = await import("drizzle-orm");
  const rows = await db
    .select({
      name: s.suppliers.name,
      products: sql<number>`count(distinct ${s.products.id})::int`,
      stored: sql<number>`count(distinct ${s.products.id}) filter (where ${s.products.imageBlobPathname} is not null)::int`,
      matched: sql<number>`count(distinct ${s.products.id}) filter (where ${s.products.embedding} is not null)::int`,
      sized: sql<number>`count(distinct ${s.products.id}) filter (where ${s.products.widthMm} is not null or ${s.products.depthMm} is not null or ${s.products.heightMm} is not null)::int`,
      pricedProducts: sql<number>`count(distinct ${s.products.id}) filter (where ${s.productVariants.retailCents} is not null)::int`,
      options: sql<number>`count(${s.productVariants.id})::int`,
    })
    .from(s.suppliers)
    .leftJoin(s.products, eq(s.products.supplierId, s.suppliers.id))
    .leftJoin(s.productVariants, eq(s.productVariants.productId, s.products.id))
    .innerJoin(s.studios, eq(s.studios.id, s.suppliers.studioId))
    .where(eq(s.studios.slug, "anju-designs"))
    .groupBy(s.suppliers.name)
    .orderBy(sql`count(distinct ${s.products.id}) desc`);
  console.log("supplier | products | options | priced | pictures | sized | style");
  let t = [0, 0, 0, 0, 0, 0];
  for (const r of rows) { console.log([r.name, r.products, r.options, r.pricedProducts, r.stored, r.sized, r.matched].join(" | ")); [r.products, r.options, r.pricedProducts, r.stored, r.sized, r.matched].forEach((v, i) => (t[i] += v)); }
  console.log(["TOTAL", ...t].join(" | "));
  const size = await db.execute(sql`select pg_size_pretty(pg_database_size(current_database())) as size`);
  console.log("db size", JSON.stringify(size.rows));
}
main().catch((e) => { console.error(String(e).slice(0, 300)); process.exit(1); });
