import { Landmark } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { MarginWatch, marginWatchRow } from "@/components/finance/margin-watch";
import { PeriodSwitcher } from "@/components/finance/period-switcher";
import { TrendChart } from "@/components/finance/trend-chart";
import { actionButton, Amount, EmptyNote, FigureGrid, FigureTile, figures, finTable, groupHeading, moneyCol, nameCol, num, SectionNav, ShowAll, TableScroll, totalsRow } from "@/components/finance/ui";
import { HelpTip } from "@/components/help-tip";
import { PrintButton } from "@/components/reports/print-button";
import { PageHeader } from "@/components/shell/page-header";
import { EmptyState, Panel, Pill } from "@/components/ui/panel";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { ageDocuments, basSummary, formatMarginBps, isLive, monthlyTrend, payablesDue, projectPnl, sortPnl, summarisePeriod, totalPnl, type PnlSort } from "@/lib/finance/figures";
import { changeFrom, dollarsAndCents, periodBefore, wholeDollars } from "@/lib/finance/format";
import { getMarginSettings } from "@/lib/finance/margin-guard";
import { inRange, lastMonths, resolvePeriod } from "@/lib/finance/periods";
import { getFinanceSettings, loadStudioFinance, projectPlan } from "@/lib/finance/queries";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { todayInBrisbane } from "@/lib/xero/drafts";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Finance" };

type Search = { period?: string; from?: string; to?: string; sort?: string; dir?: string; all?: string };

const sorts: PnlSort[] = ["margin", "profit", "invoiced", "name"];
const kindLabels: Record<string, string> = { deposit: "Deposit", progress: "Progress Payment", final: "Final Invoice", time: "Extra Design Hours", variation: "Variation" };
// How many rows a long table shows before Show All.
const SHORT = 10;
const days = (n: number) => (n === 1 ? "1 day" : `${n} days`);

export default async function FinancePage({ searchParams }: { searchParams: Promise<Search> }) {
  const ctx = await requirePermission("projects.view_costs");
  const [params, settings, data, guardrails] = await Promise.all([searchParams, getFinanceSettings(ctx.studio.id), loadStudioFinance(ctx.studio.id), getMarginSettings(ctx.studio.id)]);
  const today = todayInBrisbane();
  const period = resolvePeriod(params, today, settings.financialYearStartMonth);
  const sort: PnlSort = sorts.includes(params.sort as PnlSort) ? (params.sort as PnlSort) : "margin";
  const dir = params.dir === "desc" ? "desc" : params.dir === "asc" ? "asc" : sort === "name" || sort === "margin" ? "asc" : "desc";
  const admin = can({ platformRole: ctx.user.platformRole, role: ctx.role }, "studio.manage_accounting");
  const gst = settings.gstRegistered;
  const expanded = new Set((params.all ?? "").split(",").filter(Boolean));

  const summary = summarisePeriod({ invoices: data.invoices, bills: data.bills, movements: data.movements, range: period, gstRegistered: gst });
  // The period of the same length just before, for the small comparison under each figure.
  const before = summarisePeriod({ invoices: data.invoices, bills: data.bills, movements: data.movements, range: periodBefore(period), gstRegistered: gst });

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
  const sorted: Record<string, string> = params.sort ? { sort, dir } : {};
  const sortHref = (key: PnlSort) => `/finance?${new URLSearchParams({ ...keep, ...(params.all ? { all: params.all } : {}), sort: key, dir: sort === key ? (dir === "asc" ? "desc" : "asc") : key === "name" || key === "margin" ? "asc" : "desc" }).toString()}#profit-and-loss`;
  const ariaSort = (key: PnlSort) => (sort === key ? (dir === "asc" ? "ascending" : "descending") : undefined);
  // Show All for one table keeps the period, the sort and any other table already opened.
  const allHref = (key: string, on: boolean) => {
    const next = new Set(expanded);
    if (on) next.add(key);
    else next.delete(key);
    return `/finance?${new URLSearchParams({ ...keep, ...sorted, ...(next.size ? { all: [...next].join(",") } : {}) }).toString()}#${key}`;
  };
  const cut = <T,>(key: string, list: T[]) => (expanded.has(key) ? list : list.slice(0, SHORT));
  const csvHref = `/api/finance/gst?${new URLSearchParams({ from: period.from, to: period.to }).toString()}`;

  const overdueCents = ageing.totalCents - ageing.buckets[0].totalCents;
  const headline: { label: string; value: string; sub: string; tone?: "warn"; change?: ReturnType<typeof changeFrom>; tip?: "finance.accruals" | "finance.margin" }[] = [
    { label: "Revenue", value: wholeDollars(summary.revenue.exGst), sub: gst ? "Invoiced to clients, before GST" : "Invoiced to clients", change: changeFrom(summary.revenue.exGst, before.revenue.exGst), tip: "finance.accruals" },
    { label: "Cost of Sales", value: wholeDollars(summary.costOfSales.exGst), sub: gst ? "Supplier bills, before GST" : "Supplier bills", change: changeFrom(summary.costOfSales.exGst, before.costOfSales.exGst) },
    { label: "Gross Profit", value: wholeDollars(summary.grossProfitCents), sub: "Revenue less cost of sales", tone: summary.grossProfitCents < 0 ? "warn" : undefined, change: changeFrom(summary.grossProfitCents, before.grossProfitCents) },
    { label: "Gross Margin", value: formatMarginBps(summary.marginBps), sub: summary.marginBps == null ? "No revenue in this period" : before.marginBps == null ? "Profit as a share of revenue" : `${formatMarginBps(before.marginBps)} in the period before`, tone: summary.marginBps != null && summary.marginBps < 0 ? "warn" : undefined, tip: "finance.margin" },
    { label: "Cash Received", value: wholeDollars(summary.cashReceivedCents), sub: "Client payments in this period", change: changeFrom(summary.cashReceivedCents, before.cashReceivedCents) },
    { label: "Cash Paid Out", value: wholeDollars(summary.cashPaidCents), sub: "Supplier payments in this period", change: changeFrom(summary.cashPaidCents, before.cashPaidCents) },
    { label: "Owed to You", value: wholeDollars(summary.owedToYouCents), sub: overdueCents > 0 ? `As of today, ${wholeDollars(overdueCents)} overdue` : "As of today, none overdue", tone: overdueCents > 0 ? "warn" : undefined },
    { label: "You Owe", value: wholeDollars(summary.youOweCents), sub: payables.overdue.length ? `As of today, ${wholeDollars(payables.overdueCents)} overdue` : "As of today, to suppliers", tone: payables.overdue.length ? "warn" : undefined },
  ];

  const owed = ageing.buckets.flatMap((b) => b.docs.map((d) => ({ ...d, bucket: b })));
  const owedShown = cut("owed", owed);
  const billsDue = [...payables.overdue.map((b) => ({ ...b, group: "Overdue" })), ...payables.dueSoon.map((b) => ({ ...b, group: "Due in the Next 14 Days" }))];
  const billsShown = cut("bills", billsDue);
  const rowsShown = cut("profit-and-loss", rows);
  const movementsShown = cut("payments", movements);

  return (
    <div data-report>
      <PageHeader title="Finance" intro="Profit and loss by project, GST for your BAS, who owes what, and the money that has come in and gone out." route="/finance">
        <Link href="/finance/cash-flow" className={actionButton}>
          Cash Flow Forecast
        </Link>
        <Link href="/finance/reminders" className={actionButton}>
          Payment Reminders
        </Link>
        {admin ? (
          <Link href="/settings/accounting" className={actionButton}>
            Accounting Settings
          </Link>
        ) : null}
        <PrintButton className={actionButton} />
      </PageHeader>

      <PeriodSwitcher period={period} className="print:hidden" />
      <p className={cn("mt-3 text-sm text-muted-foreground", figures)}>
        Showing <span className="font-medium text-foreground">{period.label}</span>, {formatDate(period.from)} to {formatDate(period.to)}. Drafts and voided documents are not counted. Changes compare with the {days(inclusiveDays(period.from, period.to))} before.
      </p>

      <SectionNav
        label="Sections of this page"
        items={[
          { href: "#overview", label: "Overview" },
          { href: "#profit-and-loss", label: "Profit and Loss by Project" },
          { href: "#margin-watch", label: "Margin Watch" },
          { href: "#gst", label: "GST and BAS" },
          { href: "#owed", label: "Owed to You" },
          { href: "#bills", label: "Bills to Pay" },
          { href: "#payments", label: "Payments" },
          { href: "#trend", label: "Trend" },
          { href: "/finance/cash-flow", label: "Cash Flow", page: true },
          { href: "/finance/reminders", label: "Reminders", page: true },
        ]}
      />

      <section className="rise mt-4 scroll-mt-16" aria-label="Finance summary" id="overview">
        <FigureGrid className="lg:grid-cols-4">
          {headline.map((f) => (
            <FigureTile key={f.label} label={f.label} value={f.value} sub={f.sub} tone={f.tone} change={f.change} help={f.tip ? <HelpTip tip={f.tip} /> : null} />
          ))}
        </FigureGrid>
      </section>

      <section className="rise mt-6 scroll-mt-16" aria-label="Profit and loss by project" id="profit-and-loss">
        <Panel
          as="div"
          title="Profit and Loss by Project"
          description="Each project's figures to date, before GST, for projects still running and any invoiced or billed in this period. Received and Owing include GST. Margin so far compares invoices with supplier bills, so it moves as deposits go out and bills come in."
          action={belowTarget ? <Pill tone="warn">{belowTarget === 1 ? "1 Project Below Target" : `${belowTarget} Projects Below Target`}</Pill> : null}
          flush
        >
          {rows.length ? (
            <>
              <TableScroll label="Profit and loss by project table" tall={expanded.has("profit-and-loss")}>
                <table className={cn(finTable, "min-w-[64rem]")}>
                  <caption className="sr-only">Profit and loss by project. Sort by a column with the links in its heading.</caption>
                  <thead>
                    <tr>
                      <th scope="col" className={nameCol} aria-sort={ariaSort("name")}>
                        <SortLink href={sortHref("name")} active={sort === "name"} dir={dir}>
                          Project
                        </SortLink>
                      </th>
                      <th scope="col" className={cn(num, moneyCol)}>Budget</th>
                      <th scope="col" className={cn(num, moneyCol)}>Planned Sell</th>
                      <th scope="col" className={cn(num, moneyCol)}>Planned Margin</th>
                      <th scope="col" className={cn(num, moneyCol)} aria-sort={ariaSort("invoiced")}>
                        <SortLink href={sortHref("invoiced")} active={sort === "invoiced"} dir={dir}>
                          Invoiced
                        </SortLink>
                      </th>
                      <th scope="col" className={cn(num, moneyCol)}>Billed</th>
                      <th scope="col" className={cn(num, moneyCol)} aria-sort={ariaSort("profit")}>
                        <SortLink href={sortHref("profit")} active={sort === "profit"} dir={dir}>
                          Gross Profit
                        </SortLink>
                      </th>
                      <th scope="col" className={cn(num, "w-[7.5rem]")} aria-sort={ariaSort("margin")}>
                        <SortLink href={sortHref("margin")} active={sort === "margin"} dir={dir}>
                          Margin
                        </SortLink>
                      </th>
                      <th scope="col" className={cn(num, moneyCol)}>Received</th>
                      <th scope="col" className={cn(num, moneyCol)}>Owing</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rowsShown.map(({ id, name, clientName, pnl }) => (
                      <tr key={id}>
                        <th scope="row">
                          <Link href={`/projects/${id}/money`} className="font-medium underline-offset-4 hover:underline">
                            {name}
                          </Link>
                          <span className="block text-xs text-muted-foreground">{clientName ?? "No client yet"}</span>
                        </th>
                        <td className={num}>{pnl.budgetExGstCents == null ? <span className="text-muted-foreground">Not Set</span> : wholeDollars(pnl.budgetExGstCents)}</td>
                        <td className={num}>{wholeDollars(pnl.plannedSellExGstCents)}</td>
                        <td className={num}>
                          <Amount cents={pnl.plannedMarginExGstCents} />
                          <span className="block text-xs text-muted-foreground">{formatMarginBps(pnl.plannedMarginBps)}</span>
                        </td>
                        <td className={num}>{wholeDollars(pnl.invoiced.exGst)}</td>
                        <td className={num}>{wholeDollars(pnl.billed.exGst)}</td>
                        <td className={num}>
                          <Amount cents={pnl.grossProfitCents} />
                        </td>
                        <td className={num}>
                          <span className={cn(pnl.belowTarget && "font-medium text-destructive")}>{formatMarginBps(pnl.marginBps)}</span>
                          {pnl.belowTarget ? (
                            <span className="mt-1 block">
                              <Pill tone="warn">Below {formatMarginBps(pnl.targetMarginBps)} Target</Pill>
                            </span>
                          ) : null}
                        </td>
                        <td className={num}>{wholeDollars(pnl.receivedCents)}</td>
                        <td className={num}>{wholeDollars(pnl.owingCents)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className={totalsRow}>
                      <th scope="row">Total</th>
                      <td className={num}>{wholeDollars(totals.budgetExGstCents)}</td>
                      <td className={num}>{wholeDollars(totals.plannedSellExGstCents)}</td>
                      <td className={num}>
                        <Amount cents={totals.plannedMarginExGstCents} />
                      </td>
                      <td className={num}>{wholeDollars(totals.invoiced.exGst)}</td>
                      <td className={num}>{wholeDollars(totals.billed.exGst)}</td>
                      <td className={num}>
                        <Amount cents={totals.grossProfitCents} />
                      </td>
                      <td className={num}>{formatMarginBps(totals.marginBps)}</td>
                      <td className={num}>{wholeDollars(totals.receivedCents)}</td>
                      <td className={num}>{wholeDollars(totals.owingCents)}</td>
                    </tr>
                  </tfoot>
                </table>
              </TableScroll>
              <ShowAll href={allHref("profit-and-loss", true)} less={expanded.has("profit-and-loss") ? allHref("profit-and-loss", false) : ""} shown={rowsShown.length} total={rows.length} noun="projects" />
            </>
          ) : (
            <div className="p-6 sm:p-8">
              <EmptyState icon={Landmark} title="No Projects to Show">
                Projects appear here while they are running, and once they have an invoice or bill in the chosen period.
              </EmptyState>
            </div>
          )}
        </Panel>
      </section>

      <section className="rise mt-6 scroll-mt-16" aria-label="Margin watch" id="margin-watch">
        <MarginWatch rows={watch} canChangeGuardrails={admin} limit={expanded.has("margin-watch") ? undefined : 6} footer={<ShowAll href={allHref("margin-watch", true)} less={expanded.has("margin-watch") ? allHref("margin-watch", false) : ""} shown={Math.min(watch.length, expanded.has("margin-watch") ? watch.length : 6)} total={watch.length} noun="projects" />} />
      </section>

      <section className="rise mt-6 scroll-mt-16" aria-label="GST" id="gst">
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
              <a href={csvHref} download className={actionButton}>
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
                <FigureTile compact label="GST Collected" value={wholeDollars(bas.totals.gstOnSalesCents)} sub="On client invoices" />
                <FigureTile compact label="GST Paid" value={wholeDollars(bas.totals.gstOnPurchasesCents)} sub="On supplier bills" />
                <FigureTile compact label={bas.totals.netGstCents < 0 ? "Net GST Refund" : "Net GST to Pay"} value={wholeDollars(Math.abs(bas.totals.netGstCents))} sub="For this period" />
              </dl>
              <TableScroll label="BAS summary table">
                <table className={cn(finTable, "min-w-[44rem]")}>
                  <caption className="sr-only">BAS summary by period</caption>
                  <thead>
                    <tr>
                      <th scope="col" className={nameCol}>{settings.basPeriod === "monthly" ? "Month" : "Quarter"}</th>
                      <th scope="col" className={cn(num, "w-[10rem]")}>
                        <span className="inline-flex items-center justify-end gap-0.5">
                          G1 Total Sales <HelpTip tip="finance.g1" />
                        </span>
                      </th>
                      <th scope="col" className={cn(num, "w-[10rem]")}>
                        <span className="inline-flex items-center justify-end gap-0.5">
                          1A GST on Sales <HelpTip tip="finance.1a" />
                        </span>
                      </th>
                      <th scope="col" className={cn(num, "w-[11rem]")}>
                        <span className="inline-flex items-center justify-end gap-0.5">
                          1B GST on Purchases <HelpTip tip="finance.1b" />
                        </span>
                      </th>
                      <th scope="col" className={cn(num, moneyCol)}>Net GST</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bas.rows.map((r) => (
                      <tr key={r.key}>
                        <th scope="row">
                          {r.label}
                          <span className={cn("block text-xs text-muted-foreground", figures)}>
                            {formatDate(r.from)} to {formatDate(r.to)}
                          </span>
                        </th>
                        <td className={num}>{dollarsAndCents(r.g1Cents)}</td>
                        <td className={num}>{dollarsAndCents(r.gstOnSalesCents)}</td>
                        <td className={num}>{dollarsAndCents(r.gstOnPurchasesCents)}</td>
                        <td className={num}>
                          {dollarsAndCents(Math.abs(r.netGstCents))}
                          <span className="block text-xs text-muted-foreground">{r.netGstCents < 0 ? "Refund" : r.netGstCents > 0 ? "To Pay" : "Nil"}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className={totalsRow}>
                      <th scope="row">Total</th>
                      <td className={num}>{dollarsAndCents(bas.totals.g1Cents)}</td>
                      <td className={num}>{dollarsAndCents(bas.totals.gstOnSalesCents)}</td>
                      <td className={num}>{dollarsAndCents(bas.totals.gstOnPurchasesCents)}</td>
                      <td className={num}>
                        {dollarsAndCents(Math.abs(bas.totals.netGstCents))}
                        <span className="block text-xs font-normal text-muted-foreground">{bas.totals.netGstCents < 0 ? "Refund" : bas.totals.netGstCents > 0 ? "To Pay" : "Nil"}</span>
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </TableScroll>
              <p className="border-t border-border/70 px-6 py-4 text-sm leading-relaxed text-muted-foreground sm:px-8">
                GST is worked out as one eleventh of each invoice and bill total, which include GST. Items that are GST free, and studios that report on a cash basis, will differ. Xero holds the tax rate on every line, so its GST reports are the ones to lodge from.
              </p>
            </>
          ) : null}
        </Panel>
      </section>

      <div className="mt-6 grid items-start gap-6 2xl:grid-cols-2">
        <section className="rise min-w-0 scroll-mt-16" aria-label="Money owed to you" id="owed">
          <Panel as="div" title="Owed to You" description="Client invoices with money still owing, by how far past due they are. As of today." flush>
            <dl className="grid grid-cols-2 gap-px border-b border-border/70 bg-border/70 sm:grid-cols-5">
              {ageing.buckets.map((b) => (
                <FigureTile key={b.key} compact label={b.label} value={wholeDollars(b.totalCents)} tone={b.key !== "current" && b.totalCents > 0 ? "warn" : undefined} />
              ))}
            </dl>
            {owed.length ? (
              <>
                <TableScroll label="Invoices owed to you">
                  <table className={cn(finTable, "min-w-[38rem]")}>
                    <caption className="sr-only">Client invoices with money owing, oldest first within each age group</caption>
                    <thead>
                      <tr>
                        <th scope="col" className={nameCol}>Invoice</th>
                        <th scope="col" className="w-[8rem]">Due</th>
                        <th scope="col" className={cn(num, "w-[7rem]")}>Overdue</th>
                        <th scope="col" className={cn(num, moneyCol)}>Owing</th>
                      </tr>
                    </thead>
                    <tbody>
                      {owedShown.map((d, i) => (
                        <GroupedRow key={d.id} heading={i === 0 || owedShown[i - 1].bucket.key !== d.bucket.key ? (d.bucket.key === "current" ? "Not Yet Due" : `${d.bucket.label} Overdue`) : null} columns={4}>
                          <th scope="row">
                            <Link href={`/projects/${d.projectId}/money`} className="font-medium underline-offset-4 hover:underline">
                              {kindLabels[d.kind] ?? "Invoice"}
                              {d.xeroNumber ? ` ${d.xeroNumber}` : ""}, {projectName.get(d.projectId) ?? "Project"}
                            </Link>
                            <span className="block text-xs text-muted-foreground">{d.clientName}</span>
                          </th>
                          <td className={cn("whitespace-nowrap", figures)}>{formatDate(d.dueDate)}</td>
                          <td className={cn(num, d.daysOverdue > 0 && "text-destructive")}>{d.daysOverdue ? days(d.daysOverdue) : "Not Yet"}</td>
                          <td className={cn(num, "font-medium")}>{dollarsAndCents(d.owingCents)}</td>
                        </GroupedRow>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className={totalsRow}>
                        <th scope="row" colSpan={3}>
                          Total Owed to You
                        </th>
                        <td className={num}>{dollarsAndCents(ageing.totalCents)}</td>
                      </tr>
                    </tfoot>
                  </table>
                </TableScroll>
                <ShowAll href={allHref("owed", true)} less={expanded.has("owed") ? allHref("owed", false) : ""} shown={owedShown.length} total={owed.length} noun="invoices" />
              </>
            ) : (
              <EmptyNote>Nothing is owing on client invoices. Invoices sent to Xero appear here until they are paid in full.</EmptyNote>
            )}
          </Panel>
        </section>

        <section className="rise min-w-0 scroll-mt-16" aria-label="Bills to pay" id="bills">
          <Panel as="div" title="Bills to Pay" description="Supplier bills that are overdue or due in the next 14 days. As of today." flush>
            <dl className="grid grid-cols-2 gap-px border-b border-border/70 bg-border/70">
              <FigureTile compact label="Overdue" value={wholeDollars(payables.overdueCents)} tone={payables.overdueCents > 0 ? "warn" : undefined} />
              <FigureTile compact label="Due in 14 Days" value={wholeDollars(payables.dueSoonCents)} />
            </dl>
            {billsDue.length ? (
              <>
                <TableScroll label="Supplier bills to pay">
                  <table className={cn(finTable, "min-w-[38rem]")}>
                    <caption className="sr-only">Supplier bills overdue or due in the next 14 days</caption>
                    <thead>
                      <tr>
                        <th scope="col" className={nameCol}>Bill</th>
                        <th scope="col" className="w-[8rem]">Due</th>
                        <th scope="col" className={cn(num, "w-[7rem]")}>Overdue</th>
                        <th scope="col" className={cn(num, moneyCol)}>Owing</th>
                      </tr>
                    </thead>
                    <tbody>
                      {billsShown.map((b, i) => (
                        <GroupedRow key={b.id} heading={i === 0 || billsShown[i - 1].group !== b.group ? b.group : null} columns={4}>
                          <th scope="row">
                            <Link href={`/projects/${b.projectId}/money`} className="font-medium underline-offset-4 hover:underline">
                              {b.supplierName}, {b.supplierReference}
                            </Link>
                            <span className="block text-xs text-muted-foreground">
                              {projectName.get(b.projectId) ?? "Project"}
                              {b.status === "approved" ? ", approved to pay" : ""}
                            </span>
                          </th>
                          <td className={cn("whitespace-nowrap", figures)}>{formatDate(b.dueDate)}</td>
                          <td className={cn(num, b.days < 0 && "text-destructive")}>{b.days < 0 ? days(-b.days) : b.days === 0 ? "Due Today" : "Not Yet"}</td>
                          <td className={cn(num, "font-medium")}>{dollarsAndCents(b.owingCents)}</td>
                        </GroupedRow>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className={totalsRow}>
                        <th scope="row" colSpan={3}>
                          Total to Pay
                        </th>
                        <td className={num}>{dollarsAndCents(payables.overdueCents + payables.dueSoonCents)}</td>
                      </tr>
                    </tfoot>
                  </table>
                </TableScroll>
                <ShowAll href={allHref("bills", true)} less={expanded.has("bills") ? allHref("bills", false) : ""} shown={billsShown.length} total={billsDue.length} noun="bills" />
              </>
            ) : (
              <EmptyNote>No supplier bills are overdue or due in the next 14 days. Bills recorded on a project appear here as their due date comes up.</EmptyNote>
            )}
          </Panel>
        </section>
      </div>

      <section className="rise mt-6 scroll-mt-16" aria-label="Payments" id="payments">
        <Panel
          as="div"
          title="Payments"
          description="Money received from clients and paid to suppliers in this period. Card payments were taken here. Xero payments were recorded in Xero, such as bank transfers. Bank payments went out in a Xero batch payment."
          action={
            <span className={cn("text-muted-foreground", figures)}>
              {wholeDollars(summary.cashReceivedCents)} in, {wholeDollars(summary.cashPaidCents)} out
            </span>
          }
          flush
        >
          {movements.length ? (
            <>
              <TableScroll label="Payments in this period" tall={expanded.has("payments")}>
                <table className={cn(finTable, "min-w-[46rem]")}>
                  <caption className="sr-only">Payments in this period, newest first</caption>
                  <thead>
                    <tr>
                      <th scope="col" className={nameCol}>Payment</th>
                      <th scope="col" className="w-[8rem]">Date</th>
                      <th scope="col" className="w-[7.5rem]">Direction</th>
                      <th scope="col" className="w-[6rem]">Method</th>
                      <th scope="col" className={cn(num, moneyCol)}>Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {movementsShown.map((m) => {
                      const invoice = m.direction === "in" ? invoiceById.get(m.documentId) : undefined;
                      const bill = m.direction === "out" ? billById.get(m.documentId) : undefined;
                      const what = invoice ? `${kindLabels[invoice.kind] ?? "Invoice"}${invoice.xeroNumber ? ` ${invoice.xeroNumber}` : ""}, ${invoice.clientName}` : bill ? `${bill.supplierName}, ${bill.supplierReference}` : "Payment";
                      return (
                        <tr key={m.id}>
                          <th scope="row">
                            <span className="font-medium">{what}</span>
                            <span className="block text-xs text-muted-foreground">{projectName.get(m.projectId) ?? "Project"}</span>
                          </th>
                          <td className={cn("whitespace-nowrap", figures)}>{formatDate(m.date)}</td>
                          <td>{m.direction === "in" ? "Received" : "Paid Out"}</td>
                          <td className="text-muted-foreground">{m.method}</td>
                          <td className={cn(num, "font-medium")}>{dollarsAndCents(m.amountCents)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </TableScroll>
              <ShowAll href={allHref("payments", true)} less={expanded.has("payments") ? allHref("payments", false) : ""} shown={movementsShown.length} total={movements.length} noun="payments" />
            </>
          ) : (
            <EmptyNote>No payments in this period. Payments recorded in Xero and card payments taken here appear as they are made.</EmptyNote>
          )}
        </Panel>
      </section>

      <section className="rise mt-6 scroll-mt-16" aria-label="Monthly trend" id="trend">
        <Panel as="div" title="Last Twelve Months" description={gst ? "Revenue, cost of sales and gross profit each month, before GST, by invoice and bill date." : "Revenue, cost of sales and gross profit each month, by invoice and bill date."}>
          <TrendChart months={trend} />
        </Panel>
      </section>
    </div>
  );
}

// Both ends of a period count, so 1 July to 30 September is 92 days.
function inclusiveDays(from: string, to: string) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;
}

function SortLink({ href, active, dir, children }: { href: string; active: boolean; dir: "asc" | "desc"; children: string }) {
  return (
    <Link href={href} scroll={false} className={cn("inline-flex items-center gap-1 underline-offset-4 hover:underline pointer-coarse:min-h-11", active ? "font-semibold text-foreground" : "")}>
      {children}
      <span aria-hidden className={cn("text-[0.7rem]", active ? "text-foreground" : "text-muted-foreground/50")}>
        {active ? (dir === "asc" ? "↑" : "↓") : "↕"}
      </span>
      <span className="sr-only">{active ? `, sorted ${dir === "asc" ? "lowest first" : "highest first"}. Sort the other way.` : `, sort by ${children.toLowerCase()}`}</span>
    </Link>
  );
}

// A table row, with a ruled heading row above it when it starts a new group.
function GroupedRow({ heading, columns, children }: { heading: string | null; columns: number; children: ReactNode }) {
  return (
    <>
      {heading ? (
        <tr className="hover:bg-transparent!">
          <th scope="colgroup" colSpan={columns} className={cn(groupHeading, "py-2!")}>
            {heading}
          </th>
        </tr>
      ) : null}
      <tr>{children}</tr>
    </>
  );
}
