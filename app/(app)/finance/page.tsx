import { ArrowDown, ArrowUp, ChevronsUpDown, Inbox, Landmark } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { FinanceTabs } from "@/components/finance/finance-tabs";
import { quietHeaderButton, SettingsIconLink } from "@/components/finance/header-actions";
import { MarginWatch, marginWatchRow, sortMarginWatch } from "@/components/finance/margin-watch";
import { PeriodPicker } from "@/components/finance/period-picker";
import { TrendChart } from "@/components/finance/trend-chart";
import { actionButton, Amount, BigFigure, EmptyNote, FigureTile, figures, finTable, groupHeading, HowWorkedOut, moneyCol, nameCol, num, ShowAll, TableScroll, totalsRow } from "@/components/finance/ui";
import { HelpTip } from "@/components/help-tip";
import { PrintButton } from "@/components/reports/print-button";
import { PageHeader } from "@/components/shell/page-header";
import { Panel, Pill } from "@/components/ui/panel";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { ageDocuments, basSummary, formatMarginBps, isLive, monthlyTrend, payablesDue, projectPnl, sortPnl, summarisePeriod, totalPnl, type PnlSort } from "@/lib/finance/figures";
import { changeFrom, dollarsAndCents, periodBefore, wholeDollars } from "@/lib/finance/format";
import { getMarginSettings } from "@/lib/finance/margin-guard";
import { inRange, lastMonths, periodSummary, resolvePeriod } from "@/lib/finance/periods";
import { getFinanceSettings, loadStudioFinance, projectPlan } from "@/lib/finance/queries";
import { financeTabHref, resolveFinanceTab, type FinanceTab, type MoneyInView } from "@/lib/finance/tabs";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { todayInBrisbane } from "@/lib/xero/drafts";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Finance" };

type Search = { period?: string; from?: string; to?: string; sort?: string; dir?: string; all?: string; tab?: string; view?: string };

const sorts: PnlSort[] = ["margin", "profit", "invoiced", "name"];
const kindLabels: Record<string, string> = { deposit: "Deposit", progress: "Progress Payment", final: "Final Invoice", time: "Extra Design Hours", variation: "Variation" };
// How many rows a long table shows before Show All, and a list on the overview.
const SHORT = 10;
const TOP = 3;
// The tab, and part of Money In, that each table's Show All belongs to.
const tableTab: Record<string, { tab: FinanceTab; view?: MoneyInView }> = {
  "profit-and-loss": { tab: "profit-and-loss" },
  "margin-watch": { tab: "margin" },
  owed: { tab: "money-in", view: "owed" },
  payments: { tab: "money-in", view: "payments" },
  bills: { tab: "money-out" },
};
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
  const { tab, view } = resolveFinanceTab(params.tab, params.view);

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
  const sortHref = (key: PnlSort) => `/finance?${new URLSearchParams({ ...keep, tab: "profit-and-loss", ...(params.all ? { all: params.all } : {}), sort: key, dir: sort === key ? (dir === "asc" ? "desc" : "asc") : key === "name" || key === "margin" ? "asc" : "desc" }).toString()}`;
  const ariaSort = (key: PnlSort) => (sort === key ? (dir === "asc" ? "ascending" : "descending") : undefined);
  // Show All for one table keeps the period, the sort and any other table already opened.
  const allHref = (key: string, on: boolean) => {
    const next = new Set(expanded);
    if (on) next.add(key);
    else next.delete(key);
    const where = tableTab[key] ?? { tab };
    return `/finance?${new URLSearchParams({ ...keep, ...sorted, ...(where.tab === "overview" ? {} : { tab: where.tab }), ...(where.view === "payments" ? { view: "payments" } : {}), ...(next.size ? { all: [...next].join(",") } : {}) }).toString()}`;
  };
  const cut = <T,>(key: string, list: T[]) => (expanded.has(key) ? list : list.slice(0, SHORT));
  const csvHref = `/api/finance/gst?${new URLSearchParams({ from: period.from, to: period.to }).toString()}`;

  const overdueCents = ageing.totalCents - ageing.buckets[0].totalCents;
  // The four questions the overview answers first: what came in, what went out, what is left, and who owes what.
  const headline: { label: string; value: string; sub: ReactNode; tone?: "warn"; change?: ReturnType<typeof changeFrom>; tip?: "finance.accruals" }[] = [
    { label: "Money In", value: wholeDollars(summary.revenue.exGst), sub: gst ? "Invoiced to clients, before GST" : "Invoiced to clients", change: changeFrom(summary.revenue.exGst, before.revenue.exGst), tip: "finance.accruals" },
    { label: "Money Out", value: wholeDollars(summary.costOfSales.exGst), sub: gst ? "Supplier bills, before GST" : "Supplier bills", change: changeFrom(summary.costOfSales.exGst, before.costOfSales.exGst) },
    { label: "Profit", value: wholeDollars(summary.grossProfitCents), sub: summary.marginBps == null ? "Money in less money out" : `${formatMarginBps(summary.marginBps)} of money in`, tone: summary.grossProfitCents < 0 ? "warn" : undefined, change: changeFrom(summary.grossProfitCents, before.grossProfitCents) },
    { label: "Owed to You", value: wholeDollars(summary.owedToYouCents), sub: overdueCents > 0 ? <span className="font-medium text-clay">{wholeDollars(overdueCents)} overdue</span> : "As of today, none overdue" },
  ];
  // Smaller figures under the four, each also on its own tab.
  const secondary: { label: string; value: string; sub: string; tone?: "warn"; change?: ReturnType<typeof changeFrom>; tip?: "finance.margin" }[] = [
    { label: "Cash Received", value: wholeDollars(summary.cashReceivedCents), sub: "Client payments in this period", change: changeFrom(summary.cashReceivedCents, before.cashReceivedCents) },
    { label: "Cash Paid Out", value: wholeDollars(summary.cashPaidCents), sub: "Supplier payments in this period", change: changeFrom(summary.cashPaidCents, before.cashPaidCents) },
    { label: "Gross Margin", value: formatMarginBps(summary.marginBps), sub: summary.marginBps == null ? "No revenue in this period" : before.marginBps == null ? "Profit as a share of revenue" : `${formatMarginBps(before.marginBps)} in the period before`, tone: summary.marginBps != null && summary.marginBps < 0 ? "warn" : undefined, tip: "finance.margin" },
    { label: "You Owe", value: wholeDollars(summary.youOweCents), sub: payables.overdue.length ? `As of today, ${wholeDollars(payables.overdueCents)} overdue` : "As of today, to suppliers", tone: payables.overdue.length ? "warn" : undefined },
  ];

  const owed = ageing.buckets.flatMap((b) => b.docs.map((d) => ({ ...d, bucket: b })));
  const owedShown = cut("owed", owed);
  const billsDue = [...payables.overdue.map((b) => ({ ...b, group: "Overdue" })), ...payables.dueSoon.map((b) => ({ ...b, group: "Due in the Next 14 Days" }))];
  const billsShown = cut("bills", billsDue);
  const rowsShown = cut("profit-and-loss", rows);
  const movementsShown = cut("payments", movements);

  const tabKeep: Record<string, string> = { ...keep, ...sorted };
  const pickerKeep: Record<string, string> = { ...(tab === "overview" ? {} : { tab }), ...(tab === "money-in" && view === "payments" ? { view } : {}), ...sorted };
  const overdueToYou = owed.filter((d) => d.daysOverdue > 0).sort((a, b) => b.daysOverdue - a.daysOverdue || b.owingCents - a.owingCents);
  const invoiceName = (d: { kind: string; xeroNumber: string | null; projectId: string }) => `${kindLabels[d.kind] ?? "Invoice"}${d.xeroNumber ? ` ${d.xeroNumber}` : ""}, ${projectName.get(d.projectId) ?? "Project"}`;

  return (
    <div data-report>
      <PageHeader title="Finance" intro="How the studio is doing: profit, GST, who owes what, and the money in and out." route="/finance">
        <span className="contents max-sm:hidden">
          <PrintButton className={quietHeaderButton} />
        </span>
        {admin ? <SettingsIconLink /> : null}
      </PageHeader>

      <PeriodPicker key={`${period.key}:${period.from}:${period.to}`} period={period} summary={periodSummary(period)} keep={pickerKeep} className="-mt-6 mb-5 print:hidden" />
      <p className={cn("mb-4 hidden text-sm text-muted-foreground print:block", figures)}>
        {period.label}, {formatDate(period.from)} to {formatDate(period.to)}. Drafts and voided documents are not counted.
      </p>

      <FinanceTabs current={tab} keep={tabKeep} />

      <div className="mt-6">
        {tab === "overview" ? (
          <>
            <section className="rise" aria-label="Finance summary">
              <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-border shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] lg:grid-cols-4 print:shadow-none">
                {headline.map((f) => (
                  <BigFigure key={f.label} label={f.label} value={f.value} sub={f.sub} tone={f.tone} change={f.change} help={f.tip ? <HelpTip tip={f.tip} /> : null} />
                ))}
              </dl>
              <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-4 px-1 lg:grid-cols-4">
                {secondary.map((f) => (
                  <div key={f.label} className="min-w-0 px-4 sm:px-5">
                    <dt className="flex min-h-6 items-center gap-1 text-xs font-medium text-muted-foreground">
                      {f.label} {f.tip ? <HelpTip tip={f.tip} /> : null}
                    </dt>
                    <dd className={cn("text-lg font-semibold leading-tight", figures, f.tone === "warn" && "text-destructive")}>{f.value}</dd>
                    <p className="mt-0.5 text-xs leading-snug text-muted-foreground">{f.change && f.change.direction !== "none" ? f.change.text : f.sub}</p>
                  </div>
                ))}
              </dl>
            </section>

            <div className="mt-6 grid items-start gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
              <section className="rise min-w-0" aria-label="Monthly trend">
                <Panel as="div" title="Last Twelve Months" description="Revenue, cost of sales and gross profit each month." action={<TabLink tab="trend" keep={tabKeep} label="See Trend" />}>
                  <TrendChart months={trend} compact />
                </Panel>
              </section>
              <div className="grid min-w-0 gap-6">
                <Attention
                  title="Overdue to You"
                  label="Invoices overdue"
                  more={<TabLink tab="money-in" keep={tabKeep} label={overdueToYou.length > TOP ? `See All ${overdueToYou.length}` : "See All"} />}
                  empty="Nothing overdue."
                  rows={overdueToYou.slice(0, TOP).map((d) => ({ id: d.id, href: `/projects/${d.projectId}/money`, name: invoiceName(d), sub: `${d.clientName}, ${days(d.daysOverdue)} overdue`, amount: dollarsAndCents(d.owingCents), warn: true }))}
                />
                <Attention
                  title="Bills Due Soon"
                  label="Bills due soon"
                  more={<TabLink tab="money-out" keep={tabKeep} label={billsDue.length > TOP ? `See All ${billsDue.length}` : "See All"} />}
                  empty="No bills due in the next 14 days."
                  rows={billsDue.slice(0, TOP).map((b) => ({ id: b.id, href: `/projects/${b.projectId}/money`, name: `${b.supplierName}, ${b.supplierReference}`, sub: b.days < 0 ? `${days(-b.days)} overdue` : b.days === 0 ? "Due today" : `Due ${formatDate(b.dueDate)}`, amount: dollarsAndCents(b.owingCents), warn: b.days < 0 }))}
                />
                <Attention
                  title="Margin Watch"
                  label="Projects below their target margin"
                  more={<TabLink tab="margin" keep={tabKeep} label={watch.length > TOP ? `See All ${watch.length}` : "See All"} />}
                  empty="Every running project is at or above its target."
                  rows={sortMarginWatch(watch)
                    .slice(0, TOP)
                    .map((r) => ({ id: r.id, href: `/projects/${r.id}/schedule`, name: r.name, sub: `${formatMarginBps(r.marginBps)} against a ${formatMarginBps(r.targetBps)} target`, amount: wholeDollars(r.marginExGstCents), warn: r.health === "below_minimum" }))}
                />
              </div>
            </div>
          </>
        ) : null}

        {tab === "profit-and-loss" ? (
          <section className="rise" aria-label="Profit and loss by project">
            <Panel
              as="div"
              title="Profit and Loss by Project"
              description={
                <>
                  <p>Each project&apos;s figures to date, before GST.</p>
                  <HowWorkedOut>
                    <p>Projects still running are listed, and any project invoiced or billed in this period. Figures are before GST. Received and Owing include GST.</p>
                    <p>Margin so far compares invoices with supplier bills. It moves as deposits go out and bills come in.</p>
                  </HowWorkedOut>
                </>
              }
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
                            <SortLink href={sortHref("invoiced")} active={sort === "invoiced"} dir={dir} end>
                              Invoiced
                            </SortLink>
                          </th>
                          <th scope="col" className={cn(num, moneyCol)}>Billed</th>
                          <th scope="col" className={cn(num, moneyCol)} aria-sort={ariaSort("profit")}>
                            <SortLink href={sortHref("profit")} active={sort === "profit"} dir={dir} end>
                              Gross Profit
                            </SortLink>
                          </th>
                          <th scope="col" className={cn(num, "w-[7.5rem]")} aria-sort={ariaSort("margin")}>
                            <SortLink href={sortHref("margin")} active={sort === "margin"} dir={dir} end>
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
                              <span className={cn(pnl.marginBps == null && "text-muted-foreground", pnl.belowTarget && "font-medium text-destructive")}>{formatMarginBps(pnl.marginBps)}</span>
                              {pnl.belowTarget ? <span className="block text-xs text-muted-foreground">Below {formatMarginBps(pnl.targetMarginBps)} target</span> : null}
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
                          <td className={cn(num, totals.marginBps == null && "font-normal text-muted-foreground")}>{formatMarginBps(totals.marginBps)}</td>
                          <td className={num}>{wholeDollars(totals.receivedCents)}</td>
                          <td className={num}>{wholeDollars(totals.owingCents)}</td>
                        </tr>
                      </tfoot>
                    </table>
                  </TableScroll>
                  <ShowAll href={allHref("profit-and-loss", true)} less={expanded.has("profit-and-loss") ? allHref("profit-and-loss", false) : ""} shown={rowsShown.length} total={rows.length} noun="projects" />
                </>
              ) : (
                <EmptyNote
                  icon={Landmark}
                  action={
                    <Link href="/projects/new" className="underline underline-offset-4">
                      Start a Project
                    </Link>
                  }
                >
                  No projects running or invoiced in this period.
                </EmptyNote>
              )}
            </Panel>
          </section>
        ) : null}

        {tab === "margin" ? (
          <section className="rise" aria-label="Margin watch">
            <MarginWatch rows={watch} canChangeGuardrails={admin} limit={expanded.has("margin-watch") ? undefined : 6} footer={<ShowAll href={allHref("margin-watch", true)} less={expanded.has("margin-watch") ? allHref("margin-watch", false) : ""} shown={Math.min(watch.length, expanded.has("margin-watch") ? watch.length : 6)} total={watch.length} noun="projects" />} />
          </section>
        ) : null}

        {tab === "gst" ? (
          <section className="rise" aria-label="GST">
            <Panel
              as="div"
              title="GST and BAS"
              description={
                gst ? (
                  <>
                    <p>GST on your invoices and bills, by {settings.basPeriod === "monthly" ? "month" : "BAS quarter"}. A guide only. Confirm with your accountant or Xero before you lodge.</p>
                    <HowWorkedOut>
                      <p>GST on your client invoices and supplier bills, by {settings.basPeriod === "monthly" ? "month" : "BAS quarter"}, using invoice and bill dates. A guide to help you prepare, not a lodgement. Confirm with your accountant or Xero before you lodge.</p>
                      <p>GST is worked out as one eleventh of each invoice and bill total, which include GST. Items that are GST free, and studios that report on a cash basis, will differ. Xero holds the tax rate on every line, so its GST reports are the ones to lodge from.</p>
                    </HowWorkedOut>
                  </>
                ) : (
                  "Your studio is not registered for GST, so every amount counts in full."
                )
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
                </>
              ) : null}
            </Panel>
          </section>
        ) : null}

        {tab === "money-in" ? (
          <>
            <SubSwitch
              label="Money in"
              items={[
                { key: "owed", label: "Owed to You", href: financeTabHref("money-in", tabKeep, "owed"), active: view === "owed" },
                { key: "payments", label: "Payments", href: financeTabHref("money-in", tabKeep, "payments"), active: view === "payments" },
              ]}
            />
            {view === "owed" ? (
              <section className="rise min-w-0" aria-label="Money owed to you">
                <Panel as="div" title="Owed to You" description="Client invoices still owing, by how late they are. As of today." flush>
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
                                    {invoiceName(d)}
                                  </Link>
                                  <span className="block text-xs text-muted-foreground">{d.clientName}</span>
                                </th>
                                <td className={cn("whitespace-nowrap", figures)}>{formatDate(d.dueDate)}</td>
                                <td className={cn(num, d.daysOverdue > 0 ? "text-destructive" : "text-muted-foreground")}>{d.daysOverdue ? days(d.daysOverdue) : "Not Yet"}</td>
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
                    <EmptyNote>Nothing is owing on client invoices.</EmptyNote>
                  )}
                </Panel>
              </section>
            ) : (
              <section className="rise" aria-label="Payments">
                <Panel
                  as="div"
                  title="Payments"
                  description={
                    <>
                      <p>Money received from clients and paid to suppliers in this period.</p>
                      <HowWorkedOut>
                        <p>Card payments were taken here. Xero payments were recorded in Xero, such as bank transfers. Bank payments went out in a Xero batch payment.</p>
                      </HowWorkedOut>
                    </>
                  }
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
                    <EmptyNote icon={Inbox}>No payments in this period.</EmptyNote>
                  )}
                </Panel>
              </section>
            )}
          </>
        ) : null}

        {tab === "money-out" ? (
          <section className="rise min-w-0" aria-label="Bills to pay">
            <Panel as="div" title="Bills to Pay" description="Supplier bills overdue or due in the next 14 days. As of today." flush>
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
                            <td className={cn(num, b.days < 0 ? "text-destructive" : "text-muted-foreground")}>{b.days < 0 ? days(-b.days) : b.days === 0 ? "Due Today" : "Not Yet"}</td>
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
                <EmptyNote>No bills due in the next 14 days.</EmptyNote>
              )}
            </Panel>
          </section>
        ) : null}

        {tab === "trend" ? (
          <section className="rise" aria-label="Monthly trend">
            <Panel as="div" title="Last Twelve Months" description={gst ? "Revenue, cost of sales and gross profit each month, before GST." : "Revenue, cost of sales and gross profit each month."}>
              <TrendChart months={trend} />
            </Panel>
          </section>
        ) : null}
      </div>
    </div>
  );
}

/** A link to another tab of this page, for the foot or corner of a panel. */
function TabLink({ tab, keep, label }: { tab: FinanceTab; keep: Record<string, string>; label: string }) {
  return (
    <Link href={financeTabHref(tab, keep)} scroll={false} className="inline-flex min-h-11 items-center text-sm font-medium underline underline-offset-4 pointer-fine:min-h-0">
      {label}
    </Link>
  );
}

/** A short list on the overview of things that need a look, linking on to their tab. */
function Attention({ title, label, more, empty, rows }: { title: string; label: string; more: ReactNode; empty: string; rows: { id: string; href: string; name: string; sub: string; amount: string; warn?: boolean }[] }) {
  return (
    <section aria-label={title} className="rise rounded-2xl bg-card shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06]">
      <header className="flex items-center justify-between gap-4 px-5 pt-4 pb-2 sm:px-6">
        <h2 className="text-xl leading-tight">{title}</h2>
        {rows.length ? more : null}
      </header>
      {rows.length ? (
        <ul aria-label={label} className="divide-y divide-border/70 border-t border-border/70">
          {rows.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-4 px-5 py-3 text-sm sm:px-6">
              <span className="min-w-0">
                <Link href={r.href} className="block truncate font-medium underline-offset-4 hover:underline">
                  {r.name}
                </Link>
                <span className={cn("block truncate text-xs", r.warn ? "text-destructive" : "text-muted-foreground")}>{r.sub}</span>
              </span>
              <span className={cn("shrink-0 font-medium", figures)}>{r.amount}</span>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyNote className="px-5 pt-1 pb-4 sm:px-6">
          {empty}
        </EmptyNote>
      )}
    </section>
  );
}

/** The small switch inside a tab between two views of it, such as Owed to You and Payments. */
function SubSwitch({ label, items }: { label: string; items: { key: string; label: string; href: string; active: boolean }[] }) {
  return (
    <nav aria-label={label} className="mb-4 print:hidden">
      <ul className="inline-flex items-center gap-0.5 rounded-lg bg-muted/70 p-0.5 ring-1 ring-inset ring-foreground/[0.06]">
        {items.map((item) => (
          <li key={item.key}>
            <Link
              href={item.href}
              scroll={false}
              aria-current={item.active ? "page" : undefined}
              className={cn(
                "inline-flex h-8 items-center rounded-[0.4rem] px-3 text-[13.5px] font-medium whitespace-nowrap transition-colors pointer-coarse:h-10",
                item.active ? "bg-card text-foreground shadow-[var(--shadow-soft)] ring-1 ring-foreground/10" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

// A column heading that sorts the table. It reads as a heading, with a small arrow on the sorted column and a faint
// one on hover. What it does is said to screen readers only.
function SortLink({ href, active, dir, end, children }: { href: string; active: boolean; dir: "asc" | "desc"; end?: boolean; children: string }) {
  const Arrow = active ? (dir === "asc" ? ArrowUp : ArrowDown) : ChevronsUpDown;
  return (
    <Link href={href} scroll={false} className={cn("group/sort inline-flex items-center gap-1 rounded-sm transition-colors hover:text-foreground pointer-coarse:min-h-11", end && "flex-row-reverse", active ? "font-semibold text-foreground" : "")}>
      {children}
      <Arrow aria-hidden className={cn("size-3.5 shrink-0", active ? "text-foreground" : "text-muted-foreground opacity-0 transition-opacity group-hover/sort:opacity-60 group-focus-visible/sort:opacity-60 pointer-coarse:opacity-40")} strokeWidth={2} />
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
