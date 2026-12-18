import { ArrowLeft, ArrowUpRight, Globe, Mail } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { HelpLink } from "@/components/shell/page-header";
import { CredentialsForm, ImportSettingsForm, RunControls } from "@/components/suppliers/import-settings";
import { Panel, PanelList, PanelRow, Pill } from "@/components/ui/panel";
import { RulesManager } from "@/components/suppliers/rules-manager";
import { SupplierForm } from "@/components/suppliers/supplier-form";
import { requirePermission } from "@/lib/auth/session";
import { countSupplierProducts, getCredentialSummary, getScrapeConfig, getSupplier, listRules, listRuns } from "@/lib/catalogue/queries";
import { formatTimestamp } from "@/lib/format";
import { formatPercent } from "@/lib/pricing/money";
import { proxyConfigured } from "@/lib/scraping/supplier-fetch";
import { cn } from "@/lib/utils";
import { runStatusLabels } from "@/lib/validation/catalogue";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Supplier" };

const scheduleLabels = { off: "Manual only", daily: "Daily", weekly: "Weekly", monthly: "Monthly" } as const;

const timeFormat = new Intl.DateTimeFormat("en-AU", { hour: "numeric", minute: "2-digit", second: "2-digit", timeZone: "Australia/Brisbane" });

export default async function SupplierPage({ params }: { params: Promise<{ supplierId: string }> }) {
  const ctx = await requirePermission("suppliers.manage");
  const { supplierId } = await params;
  const supplier = z.uuid().safeParse(supplierId).success ? await getSupplier(ctx.studio.id, supplierId) : null;
  if (!supplier) notFound();
  const [rules, config, credentials, runs, productCount] = await Promise.all([listRules(ctx.studio.id, supplier.id), getScrapeConfig(ctx.studio.id, supplier.id), getCredentialSummary(ctx.studio.id, supplier.id), listRuns(ctx.studio.id, supplier.id), countSupplierProducts(ctx.studio.id, supplier.id)]);
  const running = runs.some((r) => r.status === "queued" || r.status === "running");
  const latest = runs[0];

  const domain = supplier.website ? supplier.website.replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/$/, "") : null;
  const lastRunText = latest ? `${runStatusLabels[latest.status]}, ${formatTimestamp(latest.finishedAt ?? latest.startedAt)}` : "Never";
  const facts: { label: string; value: string; href?: string; tone?: "warn" }[] = [
    { label: "Trade Discount", value: `${formatPercent(supplier.defaultDiscountBps)} off` },
    { label: "Lead Time", value: supplier.leadTimeDays == null ? "Not set" : `${supplier.leadTimeDays} days` },
    { label: "Products", value: productCount.toLocaleString("en-AU"), href: `/catalogue?supplier=${supplier.id}` },
    { label: "Last Import", value: lastRunText, tone: latest?.status === "failed" ? "warn" : undefined },
    { label: "Schedule", value: scheduleLabels[config?.schedule ?? "off"] },
  ];

  return (
    <>
      <Link href="/suppliers" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground underline underline-offset-4 transition-colors hover:text-foreground">
        <ArrowLeft aria-hidden className="size-4" />
        All Suppliers
      </Link>

      <header className="rise mt-5 rounded-2xl bg-card p-5 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-center gap-4">
            <span aria-hidden className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-clay/12 font-heading text-3xl text-clay">
              {supplier.name.slice(0, 1)}
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-4xl leading-tight">{supplier.name}</h1>
              <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                <Pill tone={supplier.active ? "sage" : "neutral"}>{supplier.active ? "In Use" : "Paused"}</Pill>
                {domain ? (
                  <a href={supplier.website!} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-foreground">
                    <Globe aria-hidden className="size-3.5" />
                    {domain}
                  </a>
                ) : null}
                {supplier.orderEmail ? (
                  <span className="inline-flex items-center gap-1">
                    <Mail aria-hidden className="size-3.5" />
                    {supplier.orderEmail}
                  </span>
                ) : (
                  <Pill tone="warn">No Order Email</Pill>
                )}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 text-sm">
            <Link href={`/catalogue?supplier=${supplier.id}`} className="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-5 font-medium text-primary-foreground">
              View Products
              <span aria-hidden>
                <ArrowUpRight className="size-4" />
              </span>
            </Link>
            <HelpLink route="/suppliers/[supplierId]" />
          </div>
        </div>
        <dl className="mt-5 grid grid-cols-2 gap-px overflow-hidden rounded-xl bg-border/70 ring-1 ring-border/70 sm:grid-cols-3 lg:grid-cols-5">
          {facts.map((f) => (
            <div key={f.label} className="bg-background/60 px-4 py-3">
              <dt className="text-xs text-muted-foreground">{f.label}</dt>
              <dd className={cn("mt-0.5 truncate text-[15px] font-medium", f.tone === "warn" && "text-destructive")}>
                {f.href ? (
                  <Link href={f.href} className="underline-offset-4 hover:underline">
                    {f.value}
                  </Link>
                ) : (
                  f.value
                )}
              </dd>
            </div>
          ))}
        </dl>
      </header>

      <div className="mt-6 grid items-start gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="grid min-w-0 gap-6">
          <Panel className="rise" title="Details" bodyClassName="pt-4">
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

          <Panel className="rise" title="Trade Discount Rules" description="For brands or categories with a different discount. A trade price entered on a product always wins." bodyClassName="pt-4">
            <RulesManager
              supplierId={supplier.id}
              defaultDiscount={formatPercent(supplier.defaultDiscountBps)}
              rules={rules.map((r) => ({ id: r.id, label: `${r.matchType === "brand" ? "Brand" : "Category"}: ${r.matchValue}`, discount: formatPercent(r.discountBps) }))}
            />
          </Panel>
        </div>

        <div className="grid min-w-0 gap-6 xl:sticky xl:top-6">
          <Panel
            className="rise"
            title="Product Import"
            description={
              <>
                Keep products and prices up to date from their website, or{" "}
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
            bodyClassName="pt-4"
          >
            <RunControls supplierId={supplier.id} running={running} canRun={Boolean(config?.startUrls.length)} />
            {latest ? (
              <div className="mt-4 rounded-xl bg-background/70 p-4 text-sm ring-1 ring-foreground/[0.06]">
                <p className="flex flex-wrap items-center gap-2">
                  <Pill tone={latest.status === "failed" ? "warn" : latest.status === "succeeded" ? "sage" : "neutral"}>{runStatusLabels[latest.status]}</Pill>
                  <span className="text-muted-foreground">
                    {formatTimestamp(latest.startedAt)} at {timeFormat.format(latest.startedAt)}
                  </span>
                </p>
                <p className="mt-2 text-muted-foreground">
                  {latest.productsSeen.toLocaleString("en-AU")} read, {latest.productsNew.toLocaleString("en-AU")} new, {latest.pricesChanged.toLocaleString("en-AU")} price changes, {latest.discontinued.toLocaleString("en-AU")} discontinued
                  {latest.proxyRequests ? `, ${latest.proxyRequests.toLocaleString("en-AU")} proxy requests` : ""}.
                </p>
                {latest.error ? (
                  <p role="alert" className="mt-3 rounded-lg bg-destructive/10 px-3 py-2 font-medium text-destructive">
                    {latest.error}
                  </p>
                ) : null}
                {latest.log.length ? (
                  <details className="mt-3" open={running}>
                    <summary className="cursor-pointer underline underline-offset-4">Activity Log</summary>
                    <ol aria-label="Import activity" className="mt-2 max-h-60 space-y-1 overflow-y-auto">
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
            {/* Open until the supplier has somewhere to import from, folded away once it does. */}
            <details className="mt-5 border-t border-border/70 pt-4" open={!config?.startUrls.length}>
              <summary className="cursor-pointer font-medium">Import Settings</summary>
              <div className="mt-4">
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
              </div>
            </details>
            <details className="mt-4 border-t border-border/70 pt-4">
              <summary className="cursor-pointer font-medium">Trade Portal Login</summary>
              <p className="mt-2 text-sm text-muted-foreground">
                Only needed when trade prices sit behind a sign in. The login is encrypted, never shown again, and used only to read this supplier&apos;s prices. Save it with the sign in page address, then choose Signed In Trade Portal under How to Read the Site.
              </p>
              <div className="mt-4">
                <CredentialsForm supplierId={supplier.id} savedText={credentials ? `A login was saved on ${formatTimestamp(credentials.updatedAt)}.` : null} />
              </div>
            </details>
          </Panel>

          {runs.length > 1 ? (
            <Panel className="rise" title="Earlier Imports" flush>
              <PanelList>
                {runs.slice(1, 8).map((run) => (
                  <PanelRow key={run.id} className="py-3 text-sm">
                    <span className="min-w-0">
                      <span className="block">{formatTimestamp(run.startedAt)}</span>
                      <span className="block text-xs text-muted-foreground">
                        {run.trigger === "schedule" ? "Scheduled" : "Started by hand"}, {run.productsSeen.toLocaleString("en-AU")} products, {run.pricesChanged.toLocaleString("en-AU")} price changes
                      </span>
                    </span>
                    <Pill tone={run.status === "failed" ? "warn" : run.status === "succeeded" ? "sage" : "neutral"}>{runStatusLabels[run.status]}</Pill>
                  </PanelRow>
                ))}
              </PanelList>
            </Panel>
          ) : null}
        </div>
      </div>
    </>
  );
}
