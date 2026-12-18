// One off, not committed: fills in RJ Living's missing product pictures from its sitemap, which lists a
// picture for each product page. A handful of requests, where reading every product page again would be 4,000.
import { config } from "dotenv";
config({ path: ".env.local" });
async function main() {
  const { db } = await import("../lib/db");
  const s = await import("../lib/db/schema");
  const { and, eq, isNull, sql } = await import("drizzle-orm");
  const { fetchSupplierPage, loadRobots, allowedByRobots } = await import("../lib/scraping/supplier-fetch");
  const { parseSitemap, chooseChildSitemaps } = await import("../lib/scraping/site");
  const { copyProductImages } = await import("../lib/catalogue/upsert");
  const [studio] = await db.select().from(s.studios).where(eq(s.studios.slug, "anju-designs")).limit(1);
  const [supplier] = await db.select().from(s.suppliers).where(and(eq(s.suppliers.studioId, studio.id), eq(s.suppliers.name, "RJ Living"))).limit(1);
  const origin = "https://www.rjliving.com.au";
  let robots: string;
  try { robots = await loadRobots(origin, false); } catch (e) { return console.log("STILL BLOCKED (robots):", String(e).slice(0, 120)); }
  const read = async (url: string) => {
    if (!allowedByRobots(robots, url)) throw new Error(`robots does not allow ${url}`);
    return (await fetchSupplierPage(url, { useProxy: false, accept: "application/xml,text/xml", maxBytes: 48 * 1024 * 1024 })).text;
  };
  let index: string;
  try { index = await read(`${origin}/sitemap.xml`); } catch (e) { return console.log("STILL BLOCKED (sitemap):", String(e).slice(0, 120)); }
  const children = chooseChildSitemaps(parseSitemap(index).sitemaps);
  console.log("product sitemaps:", children.length);
  const pictures = new Map<string, string>();
  for (const child of children) {
    const xml = await read(child);
    for (const block of xml.matchAll(/<url>([\s\S]*?)<\/url>/gi)) {
      const loc = /<loc>\s*([^<\s]+)/i.exec(block[1])?.[1]?.replace(/&amp;/g, "&");
      const image = /<image:loc>\s*([^<\s]+)/i.exec(block[1])?.[1]?.replace(/&amp;/g, "&");
      if (loc && image && /^https?:\/\//.test(image)) pictures.set(new URL(loc).pathname.replace(/\/$/, ""), image.slice(0, 1000));
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
  console.log("pages with a picture in the sitemap:", pictures.size);
  const missing = await db.select({ id: s.products.id, url: s.products.url }).from(s.products).where(and(eq(s.products.supplierId, supplier.id), isNull(s.products.imageUrl)));
  let set = 0;
  for (const row of missing) {
    const image = row.url ? pictures.get(new URL(row.url).pathname.replace(/\/$/, "")) : undefined;
    if (!image) continue;
    await db.update(s.products).set({ imageUrl: image, imageCheckedAt: null }).where(eq(s.products.id, row.id));
    set++;
  }
  console.log(`picture address set on ${set} of ${missing.length} products that had none`);
  let failures = 0;
  for (let i = 0; i < 400 && failures < 6; i++) {
    try { if ((await copyProductImages(studio.id, supplier.id, 40)) < 40) break; failures = 0; } catch { failures++; await new Promise((r) => setTimeout(r, 8000)); }
  }
  const [t] = await db.select({ products: sql<number>`count(*)::int`, stored: sql<number>`count(*) filter (where ${s.products.imageBlobPathname} is not null)::int` }).from(s.products).where(eq(s.products.supplierId, supplier.id));
  console.log(`DONE: ${t.stored} of ${t.products} RJ Living products have a stored picture`);
}
main().catch((e) => { console.error(String(e).slice(0, 300)); process.exit(1); });
