import { Landmark } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { MarginWatch, marginWatchRow } from "@/components/finance/margin-watch";
import { PeriodSwitcher } from "@/components/finance/period-switcher";
import { TrendChart } from "@/components/finance/trend-chart";
import { PageHeader } from "@/components/shell/page-header";
import { EmptyState, Panel, PanelList, PanelRow, Pill, Stat, StatGrid } from "@/components/ui/panel";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { ageDocuments, basSummary, formatMarginBps, isLive, monthlyTrend, payablesDue, projectPnl, sortPnl, summarisePeriod, totalPnl, type PnlSort } from "@/lib/finance/figures";
import { inRange, lastMonths, resolvePeriod } from "@/lib/finance/periods";
import { getMarginSettings } from "@/lib/finance/margin-guard";
import { getFinanceSettings, loadStudioFinance, projectPlan } from "@/lib/finance/queries";
import { formatDate } from "@/lib/format";
import { formatMoney } from "@/lib/pricing/money";
import { cn } from "@/lib/utils";
import { todayInBrisbane } from "@/lib/xero/drafts";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Finance" };

type Search = { period?: string; from?: string; to?: string; sort?: string; dir?: string };

const sorts: PnlSort[] = ["margin", "profit", "invoiced", "name"];
const kindLabels: Record<string, string> = { deposit: "Deposit", progress: "Progress Payment", final: "Final Invoice", time: "Extra Design Hours", variation: "Variation" };
const num = "text-right whitespace-nowrap";

export default async function FinancePage({ searchParams }: { searchParams: Promise<Search> }) {
  const ctx = await requirePermission("projects.view_costs");
  const [params, settings, data, guardrails] = await Promise.all([searchParams, getFinanceSettings(ctx.studio.id), loadStudioFinance(ctx.studio.id), getMarginSettings(ctx.studio.id)]);
  const today = todayInBrisbane();
  const period = resolvePeriod(params, today, settings.financialYearStartMonth);
  const sort: PnlSort = sorts.includes(params.sort as PnlSort) ? (params.sort as PnlSort) : "margin";
  const dir = params.dir === "desc" ? "desc" : params.dir === "asc" ? "asc" : sort === "name" || sort === "margin" ? "asc" : "desc";
  const admin = can({ platformRole: ctx.user.platformRole, role: ctx.role }, "studio.manage_accounting");
  const gst = settings.gstRegistered;

  const summary = summarisePeriod({ invoices: data.invoices, bills: data.bills, movements: data.movements, range: period, gstRegistered: gst });

  // Projects still running, and any with an invoice or bill in the period. Their figures are to date.
  const activeIn = (projectId: string) => [...data.invoices, ...data.bills].some((d) => d.projectId === projectId && isLive(d) && inRange(d.issueDate, period));
  const listed = data.projects.filter((p) => p.stage !== "complete" || activeIn(p.id));
  const plans = await Promise.all(listed.map((p) => projectPlan(ctx.studio.id, p)));
  const rows = sortPnl(
    listed.map((p, i) => ({
      id: p.id,
      name: p.name,
      clientName: p.clientName,
      pnl: projectPnl({ plan: plans[i], invoices: data.invoices.filter((d) => d.projectId === p.id), bills: data.bills.filter((d) => d.projectId === p.id), gstRegistered: gst }),
    })),
    sort,
    dir,
  );
  const totals = totalPnl(rows.map((r) => r.pnl));
  const belowTarget = rows.filter((r) => r.pnl.belowTarget).length;
  // Margin Watch: running projects whose selections plan to earn less than their target.
  const stageOf = new Map(data.projects.map((p) => [p.id, p.stage]));
  const watch = rows.flatMap((r) => {
    if (stageOf.get(r.id) === "complete") return [];
    const row = marginWatchRow({ id: r.id, name: r.name, clientName: r.clientName, plannedMarginBps: r.pnl.plannedMarginBps, plannedMarginExGstCents: r.pnl.plannedMarginExGstCents, targetBps: r.pnl.targetMarginBps, warnBelowBps: guardrails.warnBelowBps, blockBelowBps: guardrails.blockBelowBps });
    return row ? [row] : [];
  });

  const bas = basSummary({ invoices: data.invoices, bills: data.bills, range: period, basPeriod: settings.basPeriod, gstRegistered: gst });
  const ageing = ageDocuments(data.invoices, today);
  const payables = payablesDue(data.bills, today, 14);
  const movements = data.movements.filter((m) => inRange(m.date, period));
  const trend = monthlyTrend({ months: lastMonths(today), invoices: data.invoices, bills: data.bills, gstRegistered: gst });

  const projectName = new Map(data.projects.map((p) => [p.id, p.name]));
  const invoiceById = new Map(data.invoices.map((i) => [i.id, i]));
  const billById = new Map(data.bills.map((b) => [b.id, b]));
  const keep: Record<string, string> = params.period === "custom" && params.from && params.to ? { period: "custom", from: params.from, to: params.to } : { period: period.key };
  const sortHref = (key: PnlSort) => `/finance?${new URLSearchParams({ ...keep, sort: key, dir: sort === key ? (dir === "asc" ? "desc" : "asc") : key === "name" || key === "margin" ? "asc" : "desc" }).toString()}#profit-and-loss`;
  const ariaSort = (key: PnlSort) => (sort === key ? (dir === "asc" ? "ascending" : "descending") : undefined);
  const csvHref = `/api/finance/gst?${new URLSearchParams({ from: period.from, to: period.to }).toString()}`;

  const headline: { label: string; value: number; sub: string; tone?: "warn" | "good" }[] = [
    { label: "Revenue", value: summary.revenue.exGst, sub: gst ? "Invoiced to clients, before GST" : "Invoiced to clients" },
    { label: "Cost of Sales", value: summary.costOfSales.exGst, sub: gst ? "Supplier bills, before GST" : "Supplier bills" },
    { label: "Gross Profit", value: summary.grossProfitCents, sub: summary.marginBps == null ? "No revenue in this period" : `${formatMarginBps(summary.marginBps)} margin`, tone: summary.grossProfitCents < 0 ? "warn" : undefined },
    { label: "Cash Received", value: summary.cashReceivedCents, sub: "Client payments in this period" },
    { label: "Cash Paid Out", value: summary.cashPaidCents, sub: "Supplier payments in this period" },
    { label: "Owed to You", value: summary.owedToYouCents, sub: ageing.buckets[0].totalCents === ageing.totalCents ? "As of today, none overdue" : `As of today, ${formatMoney(ageing.totalCents - ageing.buckets[0].totalCents)} overdue`, tone: ageing.totalCents > ageing.buckets[0].totalCents ? "warn" : undefined },
    { label: "You Owe", value: summary.youOweCents, sub: payables.overdue.length ? `As of today, ${formatMoney(payables.overdueCents)} overdue` : "As of today, to suppliers", tone: payables.overdue.length ? "warn" : undefined },
  ];

  return (
    <>
      <PageHeader title="Finance" intro="Profit and loss by project, GST for your BAS, who owes what, and the money that has come in and gone out." route="/finance">
        <Link href="/finance/cash-flow" className="inline-flex h-11 items-center rounded-full px-4 ring-1 ring-foreground/10 transition-colors hover:bg-card pointer-fine:h-10">
          Cash Flow Forecast
        </Link>
        <Link href="/finance/reminders" className="inline-flex h-11 items-center rounded-full px-4 ring-1 ring-foreground/10 transition-colors hover:bg-card pointer-fine:h-10">
          Payment Reminders
        </Link>
        {admin ? (
          <Link href="/settings/accounting" className="inline-flex h-11 items-center rounded-full px-4 ring-1 ring-foreground/10 transition-colors hover:bg-card pointer-fine:h-10">
            Accounting Settings
          </Link>
        ) : null}
      </PageHeader>

      <PeriodSwitcher period={period} />
      <p className="mt-3 text-sm text-muted-foreground">
        Showing {period.label}, {formatDate(period.from)} to {formatDate(period.to)}. Drafts and voided documents are not counted.
      </p>

      <section className="rise mt-8" aria-label="Finance summary">
        <StatGrid className="grid-cols-2 lg:grid-cols-4">
          {headline.map((f) => (
            <Stat key={f.label} label={f.label} value={formatMoney(f.value)} sub={f.sub} tone={f.tone} />
          ))}
        </StatGrid>
      </section>

      <section className="rise mt-10 scroll-mt-6" aria-label="Profit and loss by project" id="profit-and-loss">
        <Panel
          as="div"
          title="Profit and Loss by Project"
          description={`Each project's figures to date, before GST, for projects still running and any invoiced or billed in this period. Received and Owing include GST. Margin so far compares invoices with supplier bills, so it moves as deposits go out and bills come in.`}
          action={belowTarget ? <Pill tone="warn">{belowTarget === 1 ? "1 Project Below Target" : `${belowTarget} Projects Below Target`}</Pill> : null}
          flush
        >
          {rows.length ? (
            <div className="overflow-x-auto">
              <table className="min-w-[68rem]">
                <caption className="sr-only">Profit and loss by project. Sort by a column with the links in its heading.</caption>
                <thead>
                  <tr>
                    <th scope="col" aria-sort={ariaSort("name")}>
                      <SortLink href={sortHref("name")} active={sort === "name"} dir={dir}>
                        Project
                      </SortLink>
                    </th>
                    <th scope="col" className={num}>Budget</th>
                    <th scope="col" className={num}>Planned Sell</th>
                    <th scope="col" className={num}>Planned Margin</th>
                    <th scope="col" className={num} aria-sort={ariaSort("invoiced")}>
                      <SortLink href={sortHref("invoiced")} active={sort === "invoiced"} dir={dir}>
                        Invoiced
                      </SortLink>
                    </th>
                    <th scope="col" className={num}>Billed</th>
                    <th scope="col" className={num} aria-sort={ariaSort("profit")}>
                      <SortLink href={sortHref("profit")} active={sort === "profit"} dir={dir}>
                        Gross Profit
                      </SortLink>
                    </th>
                    <th scope="col" className={num} aria-sort={ariaSort("margin")}>
                      <SortLink href={sortHref("margin")} active={sort === "margin"} dir={dir}>
                        Margin
                      </SortLink>
                    </th>
                    <th scope="col" className={num}>Received</th>
                    <th scope="col" className={num}>Owing</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ id, name, clientName, pnl }) => (
                    <tr key={id}>
                      <th scope="row" className="py-4 pr-4 text-left font-normal">
                        <Link href={`/projects/${id}/money`} className="font-medium underline-offset-4 hover:underline">
                          {name}
                        </Link>
                        <span className="block text-sm text-muted-foreground">{clientName ?? "No client yet"}</span>
                      </th>
                      <td className={num}>{pnl.budgetExGstCents == null ? <span className="text-muted-foreground">Not Set</span> : formatMoney(pnl.budgetExGstCents)}</td>
                      <td className={num}>{formatMoney(pnl.plannedSellExGstCents)}</td>
                      <td className={num}>
                        {formatMoney(pnl.plannedMarginExGstCents)}
                        <span className="block text-sm text-muted-foreground">{formatMarginBps(pnl.plannedMarginBps)}</span>
                      </td>
                      <td className={num}>{formatMoney(pnl.invoiced.exGst)}</td>
                      <td className={num}>{formatMoney(pnl.billed.exGst)}</td>
                      <td className={cn(num, pnl.grossProfitCents < 0 && "text-destructive")}>{formatMoney(pnl.grossProfitCents)}</td>
                      <td className={num}>
                        <span className={cn(pnl.belowTarget && "font-medium text-destructive")}>{formatMarginBps(pnl.marginBps)}</span>
                        {pnl.belowTarget ? (
                          <span className="mt-1 block">
                            <Pill tone="warn">Below {formatMarginBps(pnl.targetMarginBps)} Target</Pill>
                          </span>
                        ) : null}
                      </td>
                      <td className={num}>{formatMoney(pnl.receivedCents)}</td>
                      <td className={num}>{formatMoney(pnl.owingCents)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-border font-medium [&>*]:px-4 [&>*]:py-4 [&>*:first-child]:pl-6 sm:[&>*:first-child]:pl-8 [&>*:last-child]:pr-6 sm:[&>*:last-child]:pr-8">
                    <th scope="row" className="text-left">
                      Total
                    </th>
                    <td className={num}>{formatMoney(totals.budgetExGstCents)}</td>
                    <td className={num}>{formatMoney(totals.plannedSellExGstCents)}</td>
                    <td className={num}>{formatMoney(totals.plannedMarginExGstCents)}</td>
                    <td className={num}>{formatMoney(totals.invoiced.exGst)}</td>
                    <td className={num}>{formatMoney(totals.billed.exGst)}</td>
                    <td className={cn(num, totals.grossProfitCents < 0 && "text-destructive")}>{formatMoney(totals.grossProfitCents)}</td>
                    <td className={num}>{formatMarginBps(totals.marginBps)}</td>
                    <td className={num}>{formatMoney(totals.receivedCents)}</td>
                    <td className={num}>{formatMoney(totals.owingCents)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          ) : (
            <div className="p-6 sm:p-8">
              <EmptyState icon={Landmark} title="No Projects to Show">
                Projects appear here while they are running, and once they have an invoice or bill in the chosen period.
              </EmptyState>
            </div>
          )}
        </Panel>
      </section>

      <section className="rise mt-6 scroll-mt-6" aria-label="Margin watch" id="margin-watch">
        <MarginWatch rows={watch} canChangeGuardrails={admin} />
      </section>

      <section className="rise mt-6" aria-label="GST">
        <Panel
          as="div"
          title="GST and BAS"
          description={
            gst
              ? `GST on your client invoices and supplier bills, by ${settings.basPeriod === "monthly" ? "month" : "BAS quarter"}, using invoice and bill dates. A guide to help you prepare, not a lodgement. Confirm with your accountant or Xero before you lodge.`
              : "Your studio is set as not registered for GST, so no GST is worked out and every amount counts in full."
          }
          action={
            gst ? (
              <a href={csvHref} download className="inline-flex h-10 items-center rounded-full px-4 font-medium ring-1 ring-inset ring-foreground/15 transition-colors hover:ring-foreground/35 pointer-coarse:h-11">
                Download GST CSV
              </a>
            ) : admin ? (
              <Link href="/settings/accounting#finance-settings" className="underline underline-offset-4">
                Change GST Settings
              </Link>
            ) : null
          }
          flush
        >
          {gst ? (
            <>
              <dl className="grid gap-px border-b border-border/70 bg-border/70 sm:grid-cols-3">
                <Figure label="GST Collected" value={formatMoney(bas.totals.gstOnSalesCents)} sub="On client invoices" />
                <Figure label="GST Paid" value={formatMoney(bas.totals.gstOnPurchasesCents)} sub="On supplier bills" />
                <Figure label={bas.totals.netGstCents < 0 ? "Net GST Refund" : "Net GST to Pay"} value={formatMoney(Math.abs(bas.totals.netGstCents))} sub="For this period" />
              </dl>
              <div className="overflow-x-auto">
                <table className="min-w-[44rem]">
                  <caption className="sr-only">BAS summary by period</caption>
                  <thead>
                    <tr>
                      <th scope="col">{settings.basPeriod === "monthly" ? "Month" : "Quarter"}</th>
                      <th scope="col" className={num}>G1 Total Sales</th>
                      <th scope="col" className={num}>1A GST on Sales</th>
                      <th scope="col" className={num}>1B GST on Purchases</th>
                      <th scope="col" className={num}>Net GST</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bas.rows.map((r) => (
                      <tr key={r.key}>
                        <th scope="row" className="py-4 pr-4 text-left font-normal">
                          {r.label}
                          <span className="block text-sm text-muted-foreground">
                            {formatDate(r.from)} to {formatDate(r.to)}
                          </span>
                        </th>
                        <td className={num}>{formatMoney(r.g1Cents)}</td>
                        <td className={num}>{formatMoney(r.gstOnSalesCents)}</td>
                        <td className={num}>{formatMoney(r.gstOnPurchasesCents)}</td>
                        <td className={num}>
                          {formatMoney(Math.abs(r.netGstCents))}
                          <span className="block text-sm text-muted-foreground">{r.netGstCents < 0 ? "Refund" : r.netGstCents > 0 ? "To Pay" : "Nil"}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-border font-medium [&>*]:px-4 [&>*]:py-4 [&>*:first-child]:pl-6 sm:[&>*:first-child]:pl-8 [&>*:last-child]:pr-6 sm:[&>*:last-child]:pr-8">
                      <th scope="row" className="text-left">
                        Total
                      </th>
                      <td className={num}>{formatMoney(bas.totals.g1Cents)}</td>
                      <td className={num}>{formatMoney(bas.totals.gstOnSalesCents)}</td>
                      <td className={num}>{formatMoney(bas.totals.gstOnPurchasesCents)}</td>
                      <td className={num}>{formatMoney(Math.abs(bas.totals.netGstCents))}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
              <p className="border-t border-border/70 px-6 py-4 text-sm leading-relaxed text-muted-foreground sm:px-8">
                GST is worked out as one eleventh of each invoice and bill total, which include GST. Items that are GST free, and studios that report on a cash basis, will differ. Xero holds the tax rate on every line, so its GST reports are the ones to lodge from.
              </p>
            </>
          ) : null}
        </Panel>
      </section>

      <div className="mt-6 grid items-start gap-6 xl:grid-cols-2">
        <section className="rise min-w-0" aria-label="Money owed to you">
          <Panel as="div" title="Owed to You" description="Client invoices with money still owing, by how far past due they are. As of today." flush>
            <dl className="grid grid-cols-2 gap-px bg-border/70 sm:grid-cols-5">
              {ageing.buckets.map((b) => (
                <div key={b.key} className="bg-card px-4 py-3 max-sm:last:col-span-2">
                  <dt className="text-xs text-muted-foreground">{b.label}</dt>
                  <dd className={cn("mt-0.5 font-medium", b.key !== "current" && b.totalCents > 0 && "text-destructive")}>{formatMoney(b.totalCents)}</dd>
                </div>
              ))}
            </dl>
            {ageing.totalCents ? (
              <div className="border-t border-border/70">
                {ageing.buckets
                  .filter((b) => b.docs.length)
                  .map((b) => (
                    <div key={b.key}>
                      <h3 className="bg-background/50 px-6 py-2 text-xs font-semibold tracking-[0.12em] text-muted-foreground uppercase sm:px-8">{b.key === "current" ? "Not Yet Due" : `${b.label} Overdue`}</h3>
                      <PanelList label={b.key === "current" ? "Invoices not yet due" : `Invoices ${b.label.toLowerCase()} overdue`}>
                        {b.docs.map((d) => (
                          <PanelRow key={d.id}>
                            <span className="min-w-0">
                              <Link href={`/projects/${d.projectId}/money`} className="font-medium underline-offset-4 hover:underline">
                                {kindLabels[d.kind] ?? "Invoice"}
                                {d.xeroNumber ? ` ${d.xeroNumber}` : ""}, {projectName.get(d.projectId) ?? "Project"}
                              </Link>
                              <span className="block text-sm text-muted-foreground">
                                {d.clientName}, due {formatDate(d.dueDate)}
                                {d.daysOverdue ? `, ${d.daysOverdue === 1 ? "1 day" : `${d.daysOverdue} days`} overdue` : ""}
                              </span>
                            </span>
                            <span className="font-medium">{formatMoney(d.owingCents)}</span>
                          </PanelRow>
                        ))}
                      </PanelList>
                    </div>
                  ))}
              </div>
            ) : (
              <p className="border-t border-border/70 px-6 py-6 text-muted-foreground sm:px-8">Nothing is owing on client invoices.</p>
            )}
          </Panel>
        </section>

        <section className="rise min-w-0" aria-label="Bills to pay">
          <Panel as="div" title="Bills to Pay" description="Supplier bills that are overdue or due in the next 14 days. As of today." flush>
            <dl className="grid grid-cols-2 gap-px bg-border/70">
              <div className="bg-card px-4 py-3 sm:px-6">
                <dt className="text-xs text-muted-foreground">Overdue</dt>
                <dd className={cn("mt-0.5 font-medium", payables.overdueCents > 0 && "text-destructive")}>{formatMoney(payables.overdueCents)}</dd>
              </div>
              <div className="bg-card px-4 py-3 sm:px-6">
                <dt className="text-xs text-muted-foreground">Due in 14 Days</dt>
                <dd className="mt-0.5 font-medium">{formatMoney(payables.dueSoonCents)}</dd>
              </div>
            </dl>
            {payables.overdue.length || payables.dueSoon.length ? (
              <div className="border-t border-border/70">
                {[
                  { key: "overdue", title: "Overdue", list: payables.overdue },
                  { key: "soon", title: "Due in the Next 14 Days", list: payables.dueSoon },
                ]
                  .filter((g) => g.list.length)
                  .map((g) => (
                    <div key={g.key}>
                      <h3 className="bg-background/50 px-6 py-2 text-xs font-semibold tracking-[0.12em] text-muted-foreground uppercase sm:px-8">{g.title}</h3>
                      <PanelList label={`Bills ${g.title.toLowerCase()}`}>
                        {g.list.map((b) => (
                          <PanelRow key={b.id}>
                            <span className="min-w-0">
                              <Link href={`/projects/${b.projectId}/money`} className="font-medium underline-offset-4 hover:underline">
                                {b.supplierName}, {b.supplierReference}
                              </Link>
                              <span className="block text-sm text-muted-foreground">
                                {projectName.get(b.projectId) ?? "Project"}, due {formatDate(b.dueDate)}
                                {b.days < 0 ? `, ${-b.days === 1 ? "1 day" : `${-b.days} days`} overdue` : b.days === 0 ? ", today" : ""}
                              </span>
                            </span>
                            <span className="flex items-center gap-2">
                              {b.status === "approved" ? <Pill tone="sage">Approved to Pay</Pill> : null}
                              <span className="font-medium">{formatMoney(b.owingCents)}</span>
                            </span>
                          </PanelRow>
                        ))}
                      </PanelList>
                    </div>
                  ))}
              </div>
            ) : (
              <p className="border-t border-border/70 px-6 py-6 text-muted-foreground sm:px-8">No supplier bills are overdue or due in the next 14 days.</p>
            )}
          </Panel>
        </section>
      </div>

      <section className="rise mt-6" aria-label="Payments">
        <Panel
          as="div"
          title="Payments"
          description="Money received from clients and paid to suppliers in this period. Card payments were taken here. Xero payments were recorded in Xero, such as bank transfers. Bank payments went out in a Xero batch payment."
          action={
            <span className="text-muted-foreground">
              {formatMoney(summary.cashReceivedCents)} in, {formatMoney(summary.cashPaidCents)} out
            </span>
          }
          flush
        >
          {movements.length ? (
            <PanelList label="Payments in this period">
              {movements.slice(0, 100).map((m) => {
                const invoice = m.direction === "in" ? invoiceById.get(m.documentId) : undefined;
                const bill = m.direction === "out" ? billById.get(m.documentId) : undefined;
                const what = invoice ? `${kindLabels[invoice.kind] ?? "Invoice"}${invoice.xeroNumber ? ` ${invoice.xeroNumber}` : ""}, ${invoice.clientName}` : bill ? `${bill.supplierName}, ${bill.supplierReference}` : "Payment";
                return (
                  <PanelRow key={m.id}>
                    <span className="min-w-0">
                      <span className="font-medium">{what}</span>
                      <span className="block text-sm text-muted-foreground">
                        {formatDate(m.date)}, {projectName.get(m.projectId) ?? "Project"}
                      </span>
                    </span>
                    <span className="flex flex-wrap items-center gap-2">
                      <Pill tone={m.direction === "in" ? "good" : "neutral"}>{m.direction === "in" ? "Received" : "Paid Out"}</Pill>
                      <Pill tone={m.method === "Card" ? "plum" : m.method === "Bank" ? "slate" : "neutral"}>{m.method}</Pill>
                      <span className="ml-1 font-medium">{formatMoney(m.amountCents)}</span>
                    </span>
                  </PanelRow>
                );
              })}
            </PanelList>
          ) : (
            <p className="px-6 py-6 text-muted-foreground sm:px-8">No payments in this period.</p>
          )}
          {movements.length > 100 ? <p className="border-t border-border/70 px-6 py-4 text-sm text-muted-foreground sm:px-8">Showing the latest 100 of {movements.length} payments. Choose a shorter period to see the rest.</p> : null}
        </Panel>
      </section>

      <section className="rise mt-6" aria-label="Monthly trend">
        <Panel as="div" title="Last Twelve Months" description={gst ? "Revenue, cost of sales and gross profit each month, before GST, by invoice and bill date." : "Revenue, cost of sales and gross profit each month, by invoice and bill date."}>
          <TrendChart months={trend} />
        </Panel>
      </section>
    </>
  );
}

function SortLink({ href, active, dir, children }: { href: string; active: boolean; dir: "asc" | "desc"; children: string }) {
  return (
    <Link href={href} className={cn("inline-flex items-center gap-1 underline-offset-4 hover:underline pointer-coarse:py-2", active && "text-foreground")}>
      {children}
      {active ? <span aria-hidden>{dir === "asc" ? "↑" : "↓"}</span> : null}
      <span className="sr-only">{active ? `, sorted ${dir === "asc" ? "lowest first" : "highest first"}. Sort the other way.` : `, sort by ${children.toLowerCase()}`}</span>
    </Link>
  );
}

function Figure({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="bg-card px-6 py-4 sm:px-8">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="mt-1 font-heading text-[1.6rem] leading-none">{value}</dd>
      <p className="mt-1.5 text-xs text-muted-foreground">{sub}</p>
    </div>
  );
}
