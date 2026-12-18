import { config } from "dotenv";
config({ path: ".env.local" });
// One off, not committed: removes the handful of products an early homepage read created for two suppliers,
// which the full imports have since replaced and marked as no longer listed.
async function main() {
  const { db } = await import("../lib/db");
  const s = await import("../lib/db/schema");
  const { and, eq, inArray, isNotNull, sql } = await import("drizzle-orm");
  const [studio] = await db.select().from(s.studios).where(eq(s.studios.slug, "anju-designs")).limit(1);
  for (const name of process.argv.slice(2)) {
    const [supplier] = await db.select().from(s.suppliers).where(and(eq(s.suppliers.studioId, studio.id), eq(s.suppliers.name, name))).limit(1);
    const stale = await db.select({ id: s.products.id, name: s.products.name, blob: s.products.imageBlobPathname }).from(s.products).where(and(eq(s.products.studioId, studio.id), eq(s.products.supplierId, supplier.id), isNotNull(s.products.discontinuedAt)));
    const used = stale.length ? await db.select({ n: sql<number>`count(*)::int` }).from(s.slotOptions).innerJoin(s.productVariants, eq(s.slotOptions.variantId, s.productVariants.id)).where(inArray(s.productVariants.productId, stale.map((p) => p.id))) : [{ n: 0 }];
    console.log(name, "no longer listed:", stale.length, "| used on a project:", used[0].n, "|", stale.slice(0, 3).map((p) => p.name).join("; "));
    if (stale.length && stale.length <= 20 && used[0].n === 0) {
      const { del } = await import("@vercel/blob");
      const files = stale.map((p) => p.blob).filter((b): b is string => Boolean(b));
      if (files.length) await del(files).catch((e) => console.log("  picture cleanup skipped:", String(e).slice(0, 80)));
      await db.delete(s.products).where(inArray(s.products.id, stale.map((p) => p.id)));
      console.log("  removed", stale.length);
    }
  }
}
main().catch((e) => { console.error(String(e).slice(0, 400)); process.exit(1); });
