import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { PageHeader } from "@/components/shell/page-header";
import { CredentialsForm, ImportSettingsForm, RunControls } from "@/components/suppliers/import-settings";
import { RulesManager } from "@/components/suppliers/rules-manager";
import { SupplierForm } from "@/components/suppliers/supplier-form";
import { requirePermission } from "@/lib/auth/session";
import { getCredentialSummary, getScrapeConfig, getSupplier, listRules, listRuns } from "@/lib/catalogue/queries";
import { formatTimestamp } from "@/lib/format";
import { formatPercent } from "@/lib/pricing/money";
import { proxyConfigured } from "@/lib/scraping/supplier-fetch";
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
      <Link href="/suppliers" className="text-sm underline underline-offset-4">
        All Suppliers
      </Link>
      <div className="mt-6">
        <PageHeader title={supplier.name} intro={`${formatPercent(supplier.defaultDiscountBps)} off retail${supplier.active ? "" : ", not in use"}`} route="/suppliers/[supplierId]">
          <Link href={`/catalogue?supplier=${supplier.id}`} className="underline underline-offset-4">
            View Products
          </Link>
        </PageHeader>
      </div>

      <section>
        <h2 className="mb-6 text-2xl">Details</h2>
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
      </section>

      <section className="mt-16 border-t border-border pt-12">
        <h2 className="text-2xl">Trade Discount Rules</h2>
        <p className="mb-6 mt-2 max-w-2xl text-muted-foreground">Use rules when a brand or category has a different discount from the rest. A trade price entered on a product always wins over these.</p>
        <RulesManager
          supplierId={supplier.id}
          defaultDiscount={formatPercent(supplier.defaultDiscountBps)}
          rules={rules.map((r) => ({ id: r.id, label: `${r.matchType === "brand" ? "Brand" : "Category"}: ${r.matchValue}`, discount: formatPercent(r.discountBps) }))}
        />
      </section>

      <section className="mt-16 border-t border-border pt-12">
        <h2 className="text-2xl">Product Import</h2>
        <p className="mb-6 mt-2 max-w-2xl text-muted-foreground">
          Bring this supplier&apos;s products and prices in from their website and keep them up to date. You can also{" "}
          <Link href={`/catalogue/import?supplier=${supplier.id}`} className="text-foreground underline underline-offset-4">
            import a price list
          </Link>{" "}
          or{" "}
          <Link href={`/catalogue/new?supplier=${supplier.id}`} className="text-foreground underline underline-offset-4">
            add a product by hand
          </Link>
          .
        </p>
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
        <div className="mt-10">
          <RunControls supplierId={supplier.id} running={running} canRun={Boolean(config?.startUrls.length)} />
        </div>

        {latest ? (
          <div className="mt-8 max-w-3xl">
            <h3 className="font-sans text-sm font-semibold tracking-normal">Latest Import</h3>
            <p className="mt-1">
              <span className="font-medium">{runStatusLabels[latest.status]}</span>
              <span className="text-muted-foreground">
                , started {formatTimestamp(latest.startedAt)} at {timeFormat.format(latest.startedAt)}. {latest.productsSeen.toLocaleString("en-AU")} products read, {latest.productsNew.toLocaleString("en-AU")} new, {latest.pricesChanged.toLocaleString("en-AU")} price changes, {latest.discontinued.toLocaleString("en-AU")} discontinued
                {latest.proxyRequests ? `, ${latest.proxyRequests.toLocaleString("en-AU")} proxy requests` : ""}.
              </span>
            </p>
            {latest.error ? (
              <p role="alert" className="mt-2 text-sm font-medium text-destructive">
                {latest.error}
              </p>
            ) : null}
            {latest.log.length ? (
              <details className="mt-4" open={running}>
                <summary className="cursor-pointer text-sm underline underline-offset-4">Activity Log</summary>
                <ol aria-label="Import activity" className="mt-3 max-h-72 space-y-1 overflow-y-auto border border-border bg-card p-4 text-sm">
                  {latest.log.map((entry, i) => (
                    <li key={i}>
                      <span className="text-muted-foreground">{timeFormat.format(new Date(entry.at))}</span> {entry.message}
                    </li>
                  ))}
                </ol>
              </details>
            ) : null}
          </div>
        ) : null}

        {runs.length > 1 ? (
          <div className="mt-8 max-w-3xl">
            <h3 className="font-sans text-sm font-semibold tracking-normal">Earlier Imports</h3>
            <ul className="mt-2 divide-y divide-border border-y border-border text-sm">
              {runs.slice(1).map((run) => (
                <li key={run.id} className="flex flex-wrap items-baseline justify-between gap-3 py-2">
                  <span>
                    {formatTimestamp(run.startedAt)}, {run.trigger === "schedule" ? "scheduled" : "started by hand"}
                  </span>
                  <span className="text-muted-foreground">
                    {runStatusLabels[run.status]}, {run.productsSeen.toLocaleString("en-AU")} products, {run.pricesChanged.toLocaleString("en-AU")} price changes
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>

      <section className="mt-16 border-t border-border pt-12">
        <h2 className="text-2xl">Trade Portal Login</h2>
        <p className="mb-6 mt-2 max-w-2xl text-muted-foreground">
          Only needed when trade prices sit behind a sign in. The login is encrypted, is never shown again after saving, and is used only to read this supplier&apos;s prices. Save it with the address of the sign in page, then choose Signed In Trade Portal under How to Read the Site.
        </p>
        <CredentialsForm supplierId={supplier.id} savedText={credentials ? `A login was saved on ${formatTimestamp(credentials.updatedAt)}.` : null} />
      </section>
    </>
  );
}
