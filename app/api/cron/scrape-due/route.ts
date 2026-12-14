import { and, eq, inArray, lte, ne } from "drizzle-orm";
import { start } from "workflow/api";
import { db } from "@/lib/db";
import { scrapeConfigs, scrapeRuns, suppliers } from "@/lib/db/schema";
import { nextRunAfter } from "@/lib/validation/catalogue";
import { scrapeSupplierWorkflow } from "@/workflows/scrape-supplier";

// Runs hourly from Vercel Cron and starts any supplier import whose scheduled time has arrived.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Unauthorized", { status: 401 });

  const now = new Date();
  const due = await db
    .select({ config: scrapeConfigs })
    .from(scrapeConfigs)
    .innerJoin(suppliers, eq(scrapeConfigs.supplierId, suppliers.id))
    .where(and(ne(scrapeConfigs.schedule, "off"), lte(scrapeConfigs.nextRunAt, now), eq(suppliers.active, true)))
    .limit(20);

  let started = 0;
  for (const { config } of due) {
    await db.update(scrapeConfigs).set({ nextRunAt: nextRunAfter(config.schedule, now) }).where(eq(scrapeConfigs.supplierId, config.supplierId));
    const active = await db
      .select({ id: scrapeRuns.id })
      .from(scrapeRuns)
      .where(and(eq(scrapeRuns.supplierId, config.supplierId), inArray(scrapeRuns.status, ["queued", "running"])))
      .limit(1);
    if (active.length) continue;
    const [run] = await db.insert(scrapeRuns).values({ studioId: config.studioId, supplierId: config.supplierId, trigger: "schedule" }).returning({ id: scrapeRuns.id });
    try {
      await start(scrapeSupplierWorkflow, [run.id]);
      started++;
    } catch (error) {
      console.error("Scheduled import could not start", config.supplierId, error);
      await db.update(scrapeRuns).set({ status: "failed", error: "The scheduled import could not be started.", finishedAt: new Date() }).where(eq(scrapeRuns.id, run.id));
    }
  }
  return Response.json({ due: due.length, started });
}
