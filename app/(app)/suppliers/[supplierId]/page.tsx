import { ArrowLeft, ArrowUpRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { PageHeader } from "@/components/shell/page-header";
import { CredentialsForm, ImportSettingsForm, RunControls } from "@/components/suppliers/import-settings";
import { Panel, Pill, stackBody, stackCell, stackHead, stackRow, stackTable } from "@/components/ui/panel";
import { RulesManager } from "@/components/suppliers/rules-manager";
import { SupplierForm } from "@/components/suppliers/supplier-form";
import { requirePermission } from "@/lib/auth/session";
import { getCredentialSummary, getScrapeConfig, getSupplier, listRules, listRuns } from "@/lib/catalogue/queries";
import { formatTimestamp } from "@/lib/format";
import { formatPercent } from "@/lib/pricing/money";
import { proxyConfigured } from "@/lib/scraping/supplier-fetch";
import { cn } from "@/lib/utils";
import { runStatusLabels } from "@/lib/validation/catalogue";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Supplier" };

const timeFormat = new Intl.DateTimeFormat("en-AU", { hour: "numeric", minute: "2-digit", second: "2-digit", timeZone: "Australia/Brisbane" });

export default async function SupplierPage({ params }: { params: Promise<{ supplierId: string }> }) {
  const ctx = await requirePermission("suppliers.manage");
  const { supplierId } = await params;
  const supplier = z.uuid().safeParse(supplierId).success ? await getSupplier(ctx.studio.id, supplierId) : null;
  if (!supplier) notFound();
  const [rules, config, credentials, runs] = await Promise.all([listRules(ctx.studio.id, supplier.id), getScrapeConfig(ctx.studio.id, supplier.id), getCredentialSummary(ctx.studio.id, supplier.id), listRuns(ctx.studio.id, supplier.id)]);
  const running = runs.some((r) => r.status === "queued" || r.status === "running");
  const latest = runs[0];

  return (
    <>
      <Link href="/suppliers" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground underline underline-offset-4 transition-colors hover:text-foreground">
        <ArrowLeft aria-hidden className="size-4" />
        All Suppliers
      </Link>
      <div className="mt-6">
        <PageHeader title={supplier.name} intro={`${formatPercent(supplier.defaultDiscountBps)} off retail${supplier.active ? "" : ", not in use"}`} route="/suppliers/[supplierId]">
          <Link href={`/catalogue?supplier=${supplier.id}`} className="inline-flex h-10 items-center gap-1.5 rounded-full border border-input bg-card px-5 font-medium transition-colors hover:bg-muted">
            View Products
            <ArrowUpRight aria-hidden className="size-4" />
          </Link>
        </PageHeader>
      </div>

      <div className="grid gap-6 sm:gap-8">
        <Panel className="rise" title="Details">
          <SupplierForm
            supplierId={supplier.id}
            initial={{
              name: supplier.name,
              website: supplier.website ?? "",
              contactName: supplier.contactName ?? "",
              orderEmail: supplier.orderEmail ?? "",
              phone: supplier.phone ?? "",
              accountNumber: supplier.accountNumber ?? "",
              defaultDiscount: String(supplier.defaultDiscountBps / 100),
              leadTimeDays: supplier.leadTimeDays == null ? "" : String(supplier.leadTimeDays),
              freightNote: supplier.freightNote ?? "",
              notes: supplier.notes ?? "",
              active: supplier.active,
            }}
          />
        </Panel>

        <Panel
          className="rise"
          title="Trade Discount Rules"
          description="Use rules when a brand or category has a different discount from the rest. A trade price entered on a product always wins over these."
        >
          <RulesManager
            supplierId={supplier.id}
            defaultDiscount={formatPercent(supplier.defaultDiscountBps)}
            rules={rules.map((r) => ({ id: r.id, label: `${r.matchType === "brand" ? "Brand" : "Category"}: ${r.matchValue}`, discount: formatPercent(r.discountBps) }))}
          />
        </Panel>

        <div className="grid items-start gap-6 sm:gap-8 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <Panel
            className="rise"
            title="Product Import"
            description={
              <>
                Bring this supplier&apos;s products and prices in from their website and keep them up to date. You can also{" "}
                <Link href={`/catalogue/import?supplier=${supplier.id}`} className="text-foreground underline decoration-brand underline-offset-4">
                  import a price list
                </Link>{" "}
                or{" "}
                <Link href={`/catalogue/new?supplier=${supplier.id}`} className="text-foreground underline decoration-brand underline-offset-4">
                  add a product by hand
                </Link>
                .
              </>
            }
          >
            <ImportSettingsForm
              supplierId={supplier.id}
              proxyAvailable={proxyConfigured()}
              initial={{
                tier: config?.tier ?? "structured",
                startUrls: config?.startUrls.join("\n") ?? supplier.website ?? "",
                schedule: config?.schedule ?? "off",
                useProxy: config?.useProxy ?? false,
                maxProducts: String(config?.maxProducts ?? 500),
              }}
            />
            <div className="mt-8 border-t border-border/70 pt-6">
              <RunControls supplierId={supplier.id} running={running} canRun={Boolean(config?.startUrls.length)} />
            </div>
          </Panel>

          <Panel
            className="rise"
            title="Trade Portal Login"
            description="Only needed when trade prices sit behind a sign in. The login is encrypted, is never shown again after saving, and is used only to read this supplier's prices. Save it with the address of the sign in page, then choose Signed In Trade Portal under How to Read the Site."
          >
            <CredentialsForm supplierId={supplier.id} savedText={credentials ? `A login was saved on ${formatTimestamp(credentials.updatedAt)}.` : null} />
          </Panel>
        </div>

        {latest ? (
          <Panel flush className="rise overflow-hidden" bodyClassName="border-t-0">
            <div className="px-6 py-6 sm:px-8 sm:py-7">
              <h3 className="text-[1.75rem] leading-tight">Latest Import</h3>
              <p className="mt-2 max-w-3xl text-[15px] leading-relaxed">
                <span className="font-medium">{runStatusLabels[latest.status]}</span>
                <span className="text-muted-foreground">
                  , started {formatTimestamp(latest.startedAt)} at {timeFormat.format(latest.startedAt)}. {latest.productsSeen.toLocaleString("en-AU")} products read, {latest.productsNew.toLocaleString("en-AU")} new, {latest.pricesChanged.toLocaleString("en-AU")} price changes, {latest.discontinued.toLocaleString("en-AU")} discontinued
                  {latest.proxyRequests ? `, ${latest.proxyRequests.toLocaleString("en-AU")} proxy requests` : ""}.
                </span>
              </p>
              {latest.error ? (
                <p role="alert" className="mt-3 rounded-xl bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive">
                  {latest.error}
                </p>
              ) : null}
              {latest.log.length ? (
                <details className="mt-4" open={running}>
                  <summary className="cursor-pointer text-sm underline underline-offset-4">Activity Log</summary>
                  <ol aria-label="Import activity" className="mt-3 max-h-72 space-y-1.5 overflow-y-auto rounded-xl bg-background/70 p-4 text-sm ring-1 ring-foreground/[0.06]">
                    {latest.log.map((entry, i) => (
                      <li key={i}>
                        <span className="text-muted-foreground">{timeFormat.format(new Date(entry.at))}</span> {entry.message}
                      </li>
                    ))}
                  </ol>
                </details>
              ) : null}
            </div>

            {runs.length > 1 ? (
              <div className="border-t border-border/70">
                <h3 className="px-6 pb-4 pt-6 text-[1.5rem] leading-tight sm:px-8">Earlier Imports</h3>
                <div className="overflow-x-auto">
                  <table className={cn("w-full min-w-[36rem] text-left text-sm", stackTable)}>
                    <thead className={stackHead}>
                      <tr>
                        <th scope="col">Started</th>
                        <th scope="col">Status</th>
                        <th scope="col">Products</th>
                        <th scope="col">Price Changes</th>
                      </tr>
                    </thead>
                    <tbody className={stackBody}>
                      {runs.slice(1).map((run) => (
                        <tr key={run.id} className={cn(stackRow, "max-sm:grid-cols-[minmax(0,1fr)_auto] max-sm:items-center max-sm:gap-y-1")}>
                          <td className={stackCell}>
                            {formatTimestamp(run.startedAt)}, {run.trigger === "schedule" ? "scheduled" : "started by hand"}
                          </td>
                          <td className={cn(stackCell, "max-sm:justify-self-end")}>
                            <Pill tone={run.status === "failed" ? "warn" : "neutral"}>{runStatusLabels[run.status]}</Pill>
                          </td>
                          <td className={cn(stackCell, "text-muted-foreground")}>{run.productsSeen.toLocaleString("en-AU")} products</td>
                          <td className={cn(stackCell, "text-muted-foreground max-sm:text-right!")}>{run.pricesChanged.toLocaleString("en-AU")} price changes</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null}
          </Panel>
        ) : null}
      </div>
    </>
  );
}
