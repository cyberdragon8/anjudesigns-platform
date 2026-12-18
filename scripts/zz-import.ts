// One off, not committed: full supplier imports run directly with the same functions the workflow uses.
import { config } from "dotenv";
config({ path: ".env.local" });
import { appendFileSync } from "node:fs";

const LOG = process.argv[2];
const ONLY = process.argv.slice(3);
const say = (line: string) => appendFileSync(LOG, `${new Date().toISOString().slice(11, 19)} ${line}\n`);

async function main() {
  const { db } = await import("../lib/db");
  const s = await import("../lib/db/schema");
  const { and, eq, inArray, sql } = await import("drizzle-orm");
  const { beginRun, processTask, finishRun, noteTaskFailure } = await import("../lib/scraping/run");
  const { embedMissingProducts, copyProductImages } = await import("../lib/catalogue/upsert");
  const [studio] = await db.select().from(s.studios).where(eq(s.studios.slug, "anju-designs")).limit(1);
  if (process.env.STRUCTURED) await db.update(s.scrapeConfigs).set({ tier: "structured" }).where(eq(s.scrapeConfigs.studioId, studio.id));
  const all = await db.select().from(s.suppliers).where(eq(s.suppliers.studioId, studio.id));
  const suppliers = all.filter((x) => (ONLY.length ? ONLY.includes(x.name) : true));

  await Promise.all(suppliers.map(async (supplier) => {
    const started = Date.now();
    try {
      await db.update(s.scrapeConfigs).set({ maxProducts: 20000 }).where(eq(s.scrapeConfigs.supplierId, supplier.id));
      const [run] = await db.insert(s.scrapeRuns).values({ studioId: studio.id, supplierId: supplier.id, trigger: "manual" }).returning();
      const plan = await beginRun(run.id);
      if (plan) {
        const queue = [...plan.tasks];
        let seen = 0, failures = 0, capped = false, steps = 0;
        while (queue.length) {
          if (seen >= plan.maxProducts || steps >= 4000) { capped = true; break; }
          const task = queue.shift()!;
          steps++;
          let done = false;
          for (let attempt = 0; attempt < 3 && !done; attempt++) {
            try { const r = await processTask(run.id, plan, task, plan.maxProducts - seen); seen += r.seen; queue.push(...r.newTasks); done = true; }
            catch (e) {
              const message = e instanceof Error ? e.message : "Unknown problem";
              if (attempt === 2 || (e as Error)?.name === "PermanentScrapeError") { failures++; await noteTaskFailure(run.id, task, message); say(`${supplier.name}: FAILED ${task.type} ${message.slice(0, 120)}`); done = true; }
              else await new Promise((r) => setTimeout(r, 15000 * (attempt + 1)));
            }
          }
          if (steps % 20 === 0) say(`${supplier.name}: step ${steps}, ${seen} products, ${queue.length} queued`);
          await new Promise((r) => setTimeout(r, 800));
        }
        await finishRun(run.id, plan, { failures, capped, seen });
        // finishRun only does a first slice of style vectors and pictures. Finish the rest here.
        for (let i = 0; i < 400; i++) if ((await embedMissingProducts(studio.id, supplier.id, 100).catch(() => 0)) < 100) break;
        for (let i = 0; i < 1500; i++) if ((await copyProductImages(studio.id, supplier.id, 40).catch(() => 0)) < 40) break;
      }
      const [done] = await db.select().from(s.scrapeRuns).where(eq(s.scrapeRuns.id, run.id));
      const [count] = await db.select({ products: sql<number>`count(distinct ${s.products.id})::int`, options: sql<number>`count(${s.productVariants.id})::int`, priced: sql<number>`count(${s.productVariants.retailCents})::int`, pictures: sql<number>`count(distinct ${s.products.id}) filter (where ${s.products.imageBlobPathname} is not null)::int` }).from(s.products).leftJoin(s.productVariants, eq(s.productVariants.productId, s.products.id)).where(eq(s.products.supplierId, supplier.id));
      say(`DONE ${supplier.name}: ${done.status} | run seen ${done.productsSeen}, pages ${done.pagesFetched} | catalogue ${count.products} products, ${count.options} options, ${count.priced} priced, ${count.pictures} pictures stored | ${Math.round((Date.now() - started) / 60000)} min ${done.error ? "| " + done.error.slice(0, 140) : ""}`);
      say(`     ${supplier.name} log tail: ${done.log.slice(-3).map((l) => l.message.slice(0, 100)).join(" || ")}`);
    } catch (e) { say(`CRASHED ${supplier.name}: ${String(e).slice(0, 300)}`); }
    await db.update(s.scrapeConfigs).set({ maxProducts: 5000 }).where(eq(s.scrapeConfigs.supplierId, supplier.id));
  }));
  say("ALL FINISHED");
}
main().catch((e) => { say("FATAL " + String(e).slice(0, 300)); process.exit(1); });
