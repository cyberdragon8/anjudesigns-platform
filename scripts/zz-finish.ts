// One off, not committed: finishes GlobeWest's import after the first run stalled when the computer slept,
// and copies the product pictures that RJ Living's run did not get to.
import { config } from "dotenv";
config({ path: ".env.local" });
import { appendFileSync } from "node:fs";

const LOG = process.argv[2];
const say = (line: string) => appendFileSync(LOG, `${new Date().toISOString().slice(11, 19)} ${line}\n`);

async function main() {
  const { db } = await import("../lib/db");
  const s = await import("../lib/db/schema");
  const { and, eq, inArray, sql } = await import("drizzle-orm");
  const { beginRun, processTask, finishRun, noteTaskFailure } = await import("../lib/scraping/run");
  const { embedMissingProducts, copyProductImages } = await import("../lib/catalogue/upsert");
  const [studio] = await db.select().from(s.studios).where(eq(s.studios.slug, "anju-designs")).limit(1);
  const supplierNamed = async (name: string) => (await db.select().from(s.suppliers).where(and(eq(s.suppliers.studioId, studio.id), eq(s.suppliers.name, name))).limit(1))[0];
  const totals = async (supplierId: string) =>
    (await db.select({ products: sql<number>`count(distinct ${s.products.id})::int`, options: sql<number>`count(${s.productVariants.id})::int`, priced: sql<number>`count(${s.productVariants.retailCents})::int`, pictures: sql<number>`count(distinct ${s.products.id}) filter (where ${s.products.imageBlobPathname} is not null)::int` }).from(s.products).leftJoin(s.productVariants, eq(s.productVariants.productId, s.products.id)).where(eq(s.products.supplierId, supplierId)))[0];
  // Keeps going through short failures, such as a dropped connection, instead of stopping at the first one.
  const untilDone = async (label: string, batch: number, work: () => Promise<number>) => {
    let failures = 0;
    for (let i = 0; i < 4000 && failures < 8; i++) {
      try {
        const done = await work();
        failures = 0;
        if (done < batch) return;
        if (i % 10 === 9) say(`${label}: ${(i + 1) * batch} handled`);
      } catch (e) {
        failures++;
        say(`${label}: retrying after ${String(e).slice(0, 80)}`);
        await new Promise((r) => setTimeout(r, 10_000));
      }
    }
  };

  const rj = (async () => {
    const supplier = await supplierNamed("RJ Living");
    await untilDone("RJ Living pictures", 40, () => copyProductImages(studio.id, supplier.id, 40));
    const t = await totals(supplier.id);
    say(`DONE RJ Living pictures: ${t.pictures} of ${t.products} products have a stored picture`);
  })().catch((e) => say(`CRASHED RJ Living pictures: ${String(e).slice(0, 200)}`));

  const gw = (async () => {
    const supplier = await supplierNamed("GlobeWest");
    await db.update(s.scrapeRuns).set({ status: "failed", finishedAt: new Date(), error: "Stopped before it finished." }).where(and(eq(s.scrapeRuns.supplierId, supplier.id), inArray(s.scrapeRuns.status, ["queued", "running"])));
    await db.update(s.scrapeConfigs).set({ maxProducts: 20000 }).where(eq(s.scrapeConfigs.supplierId, supplier.id));
    const [run] = await db.insert(s.scrapeRuns).values({ studioId: studio.id, supplierId: supplier.id, trigger: "manual" }).returning();
    const plan = await beginRun(run.id);
    if (!plan) throw new Error("The run could not start");
    const queue = [...plan.tasks];
    let seen = 0, failures = 0, steps = 0;
    const handle = async (task: (typeof queue)[number]) => {
      steps++;
      for (let attempt = 0; attempt < 4; attempt++) {
        try { const r = await processTask(run.id, plan, task, plan.maxProducts - seen); seen += r.seen; queue.push(...r.newTasks); break; }
        catch (e) {
          const message = e instanceof Error ? e.message : "Unknown problem";
          if (attempt === 3 || (e as Error)?.name === "PermanentScrapeError" || (e as Error)?.name === "RobotsBlockedError") { failures++; await noteTaskFailure(run.id, task, message); say(`GlobeWest: FAILED ${task.type} ${message.slice(0, 100)}`); break; }
          await new Promise((r) => setTimeout(r, 15_000 * (attempt + 1)));
        }
      }
      if (steps % 20 === 0) say(`GlobeWest: step ${steps}, ${seen} products, ${queue.length} queued`);
      await new Promise((r) => setTimeout(r, 500));
    };
    // The first few tasks find the sitemap and fill the queue, so they run one at a time.
    while (queue.length && queue.length < 4) await handle(queue.shift()!);
    // Then two batches of pages at a time, about two requests a second to the supplier's site.
    const worker = async () => {
      for (let task = queue.shift(); task; task = queue.shift()) await handle(task);
    };
    await Promise.all([worker(), worker()]);
    await finishRun(run.id, plan, { failures, capped: false, seen });
    await untilDone("GlobeWest style matching", 100, () => embedMissingProducts(studio.id, supplier.id, 100));
    await untilDone("GlobeWest pictures", 40, () => copyProductImages(studio.id, supplier.id, 40));
    await db.update(s.scrapeConfigs).set({ maxProducts: 5000 }).where(eq(s.scrapeConfigs.supplierId, supplier.id));
    const [done] = await db.select().from(s.scrapeRuns).where(eq(s.scrapeRuns.id, run.id));
    const t = await totals(supplier.id);
    say(`DONE GlobeWest: ${done.status} | run seen ${done.productsSeen}, pages ${done.pagesFetched}, ${failures} failed parts | catalogue ${t.products} products, ${t.options} options, ${t.priced} priced, ${t.pictures} pictures stored ${done.error ? "| " + done.error.slice(0, 120) : ""}`);
  })().catch((e) => say(`CRASHED GlobeWest: ${String(e).slice(0, 300)}`));

  await Promise.all([rj, gw]);
  say("ALL FINISHED");
}
main().catch((e) => { say("FATAL " + String(e).slice(0, 300)); process.exit(1); });
