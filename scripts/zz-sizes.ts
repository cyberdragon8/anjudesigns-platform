// One off, not committed: reads product pages for sizes for the named suppliers until none are left to try.
import { config } from "dotenv";
config({ path: ".env.local" });
import { appendFileSync } from "node:fs";
const LOG = process.argv[2];
const say = (line: string) => appendFileSync(LOG, `${new Date().toISOString().slice(11, 19)} ${line}\n`);
async function main() {
  const { db } = await import("../lib/db");
  const s = await import("../lib/db/schema");
  const { and, eq, sql } = await import("drizzle-orm");
  const { fillMissingSizes } = await import("../lib/scraping/sizes");
  const [studio] = await db.select().from(s.studios).where(eq(s.studios.slug, "anju-designs")).limit(1);
  await Promise.all(process.argv.slice(3).map(async (name) => {
    try {
      const [supplier] = await db.select().from(s.suppliers).where(and(eq(s.suppliers.studioId, studio.id), eq(s.suppliers.name, name))).limit(1);
      let checked = 0, sized = 0, failures = 0;
      for (let i = 0; i < 400 && failures < 6; i++) {
        try {
          const r = await fillMissingSizes(studio.id, supplier.id, { limit: 40, delayMs: Number(process.env.DELAY_MS ?? 600) });
          if (r.stopped) { checked += r.checked; sized += r.sized; say(`${name}: the site started refusing requests after ${checked} pages. Stopped. The rest are left to try another day.`); break; }
          checked += r.checked; sized += r.sized; failures = 0;
          if (i % 5 === 4) say(`${name}: ${checked} pages read, ${sized} sized`);
          if (r.checked < 40) break;
        } catch (e) { failures++; say(`${name}: retrying after ${String(e).slice(0, 80)}`); await new Promise((r) => setTimeout(r, 10_000)); }
      }
      const [t] = await db.select({ products: sql<number>`count(*)::int`, sized: sql<number>`count(*) filter (where ${s.products.widthMm} is not null)::int` }).from(s.products).where(eq(s.products.supplierId, supplier.id));
      say(`DONE ${name}: read ${checked} pages, found ${sized} | ${t.sized} of ${t.products} products now have sizes`);
    } catch (e) { say(`CRASHED ${name}: ${String(e).slice(0, 200)}`); }
  }));
  say("ALL FINISHED");
}
main().catch((e) => { say("FATAL " + String(e).slice(0, 300)); process.exit(1); });
