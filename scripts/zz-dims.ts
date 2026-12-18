// One off, not committed: fills in sizes from product descriptions that are already stored. No supplier site is contacted.
import { config } from "dotenv";
config({ path: ".env.local" });
async function main() {
  const { db } = await import("../lib/db");
  const s = await import("../lib/db/schema");
  const { and, eq, isNull, isNotNull } = await import("drizzle-orm");
  const { parseDimensions } = await import("../lib/scraping/dimensions");
  const [studio] = await db.select().from(s.studios).where(eq(s.studios.slug, "anju-designs")).limit(1);
  const rows = await db.select({ id: s.products.id, supplierId: s.products.supplierId, description: s.products.description }).from(s.products).where(and(eq(s.products.studioId, studio.id), isNull(s.products.widthMm), isNull(s.products.depthMm), isNull(s.products.heightMm), isNotNull(s.products.description)));
  const names = new Map((await db.select().from(s.suppliers).where(eq(s.suppliers.studioId, studio.id))).map((x) => [x.id, x.name]));
  const counts = new Map<string, number>();
  let done = 0;
  for (const row of rows) {
    const sizes = parseDimensions(row.description);
    if (!sizes) continue;
    await db.update(s.products).set(sizes).where(eq(s.products.id, row.id));
    counts.set(names.get(row.supplierId) ?? "?", (counts.get(names.get(row.supplierId) ?? "?") ?? 0) + 1);
    done++;
  }
  console.log(`checked ${rows.length} descriptions, sized ${done}:`, [...counts].map(([n, c]) => `${n} ${c}`).join(", "));
}
main().catch((e) => { console.error(String(e).slice(0, 300)); process.exit(1); });
