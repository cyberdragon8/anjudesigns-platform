import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { and, desc, eq, gte } from "drizzle-orm";
import { PageHeader } from "@/components/shell/page-header";
import { SupplierList, type SupplierRowData } from "@/components/suppliers/supplier-list";
import { Panel, Stat, StatGrid } from "@/components/ui/panel";
import { requirePermission } from "@/lib/auth/session";
import { listSuppliers } from "@/lib/catalogue/queries";
import { db } from "@/lib/db";
import { scrapeConfigs, scrapeRuns } from "@/lib/db/schema";
import { formatTimestamp } from "@/lib/format";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Suppliers" };

const primaryLink = "inline-flex h-10 items-center gap-2 rounded-full bg-primary px-5 font-medium text-primary-foreground";

// The start of a window of recent days, for counting this week's import results.
function daysAgo(days: number) {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

const percent = (bps: number) => String(Math.round(bps) / 100).replace(/\.0+$/, "");

export default async function SuppliersPage() {
  const ctx = await requirePermission("suppliers.manage");
  const studioId = ctx.studio.id;
  const weekAgo = daysAgo(7);
  const [rows, latestRuns, configs, recentRuns] = await Promise.all([
    listSuppliers(studioId),
    db
      .selectDistinctOn([scrapeRuns.supplierId], {
        supplierId: scrapeRuns.supplierId,
        status: scrapeRuns.status,
        startedAt: scrapeRuns.startedAt,
        finishedAt: scrapeRuns.finishedAt,
        productsNew: scrapeRuns.productsNew,
        pricesChanged: scrapeRuns.pricesChanged,
        productsSeen: scrapeRuns.productsSeen,
      })
      .from(scrapeRuns)
      .where(eq(scrapeRuns.studioId, studioId))
      .orderBy(scrapeRuns.supplierId, desc(scrapeRuns.startedAt)),
    db.select({ supplierId: scrapeConfigs.supplierId, schedule: scrapeConfigs.schedule, startUrls: scrapeConfigs.startUrls }).from(scrapeConfigs).where(eq(scrapeConfigs.studioId, studioId)),
    db
      .select({ status: scrapeRuns.status, pricesChanged: scrapeRuns.pricesChanged, productsNew: scrapeRuns.productsNew })
      .from(scrapeRuns)
      .where(and(eq(scrapeRuns.studioId, studioId), gte(scrapeRuns.startedAt, weekAgo))),
  ]);

  const data: SupplierRowData[] = rows.map(({ supplier, productCount }) => {
    const run = latestRuns.find((r) => r.supplierId === supplier.id);
    const config = configs.find((c) => c.supplierId === supplier.id);
    const detail = !run
      ? ""
      : run.status === "failed"
        ? "Check the supplier page"
        : run.status === "running" || run.status === "queued"
          ? `${run.productsSeen.toLocaleString("en-AU")} products read so far`
          : `${run.pricesChanged} price ${run.pricesChanged === 1 ? "change" : "changes"}, ${run.productsNew} new`;
    return {
      id: supplier.id,
      name: supplier.name,
      website: supplier.website,
      orderEmail: supplier.orderEmail,
      discount: percent(supplier.defaultDiscountBps),
      leadTimeDays: supplier.leadTimeDays,
      active: supplier.active,
      products: Number(productCount),
      schedule: config?.schedule ?? "off",
      canImport: Boolean(config?.startUrls?.length),
      lastRun: run ? { status: run.status, when: formatTimestamp(run.finishedAt ?? run.startedAt), detail } : null,
    };
  });

  const inUse = data.filter((s) => s.active).length;
  const totalProducts = data.reduce((sum, s) => sum + s.products, 0);
  const weekChanges = recentRuns.reduce((sum, r) => sum + r.pricesChanged, 0);
  const weekNew = recentRuns.reduce((sum, r) => sum + r.productsNew, 0);
  const failed = recentRuns.filter((r) => r.status === "failed").length;
  const noEmail = data.filter((s) => !s.orderEmail).length;

  return (
    <>
      <PageHeader eyebrow="Sourcing" title="Suppliers" intro="Your trade suppliers, their discount terms and where their products come from. Click a discount or lead time to change it." route="/suppliers">
        <Link href="/suppliers/new" className={primaryLink}>
          <Plus aria-hidden className="size-4" />
          Add Supplier
        </Link>
      </PageHeader>
      {rows.length === 0 ? (
        <Panel className="rise" title="Add Your First Supplier" description="Record their trade discount, then bring in their products from their website or a price list.">
          <Link href="/suppliers/new" className={primaryLink}>
            Add Supplier
          </Link>
        </Panel>
      ) : (
        <>
          <StatGrid className="rise mb-10 lg:grid-cols-4">
            <Stat label="In Use" value={`${inUse}`} sub={`of ${data.length} suppliers`} />
            <Stat label="Products" value={totalProducts.toLocaleString("en-AU")} sub="across every supplier" />
            <Stat label="Price Changes This Week" value={weekChanges.toLocaleString("en-AU")} sub={`${weekNew.toLocaleString("en-AU")} new products found`} />
            <Stat label="To Check" value={`${failed + noEmail}`} tone={failed + noEmail ? "warn" : undefined} sub={[failed ? `${failed} failed ${failed === 1 ? "import" : "imports"}` : null, noEmail ? `${noEmail} without an order email` : null].filter(Boolean).join(", ") || "Nothing needs attention"} />
          </StatGrid>
          <SupplierList rows={data} />
        </>
      )}
    </>
  );
}
