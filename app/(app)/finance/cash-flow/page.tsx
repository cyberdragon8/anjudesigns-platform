import type { Metadata } from "next";
import Link from "next/link";
import { CashflowChart } from "@/components/finance/cashflow-chart";
import { ExpectationForm, OpeningBalanceForm, ProjectPlanForm } from "@/components/finance/cashflow-forms";
import { PageHeader } from "@/components/shell/page-header";
import { actionButton, FigureGrid, FigureTile, figures, finTable, groupHeading, moneyCol, nameCol, num, SectionNav, TableScroll } from "@/components/finance/ui";
import { PrintButton } from "@/components/reports/print-button";
import { Panel, Pill } from "@/components/ui/panel";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { flowKindLabels, lateText, likelihoodLabel, type FlowItem, type PlacedItem } from "@/lib/finance/cashflow";
import { studioForecast } from "@/lib/finance/cashflow-queries";
import { formatDate } from "@/lib/format";
import { dollarsAndCents, wholeDollars } from "@/lib/finance/format";
import { moneyInputValue } from "@/lib/pricing/money";
import { cn } from "@/lib/utils";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Cash Flow Forecast" };

type Search = { view?: string; project?: string; unsure?: string };

const chip = (active: boolean) => cn("inline-flex h-10 items-center rounded-full px-4 text-sm font-medium transition-colors pointer-coarse:h-11", active ? "bg-foreground text-background" : "ring-1 ring-inset ring-foreground/15 hover:ring-foreground/35");

export default async function CashFlowPage({ searchParams }: { searchParams: Promise<Search> }) {
  const ctx = await requirePermission("projects.view_costs");
  const params = await searchParams;
  const view = params.view === "months" ? "months" : "weeks";
  const countUnsure = params.unsure === "1";
  const actor = { platformRole: ctx.user.platformRole, role: ctx.role };
  const canEdit = can(actor, "projects.manage");
  const admin = can(actor, "studio.manage_accounting");

  const { forecast, data, opening, startCents, today } = await studioForecast(ctx.studio.id, { view, projectId: params.project, countUnsure });
  const projectId = params.project && data.projects.some((p) => p.id === params.project) ? params.project : "";
  const unit = view === "months" ? "Month" : "Week";
  const balanceName = forecast.hasOpening ? "Balance" : "Running Net";
  const query = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams();
    const merged: Record<string, string | null> = { view: view === "months" ? "months" : null, project: projectId || null, unsure: countUnsure ? "1" : null, ...changes };
    for (const [key, value] of Object.entries(merged)) if (value) next.set(key, value);
    const text = next.toString();
    return text ? `?${text}` : "";
  };
  const low = forecast.lowest;
  const planned = data.planned.filter((p) => !projectId || p.projectId === projectId);
  const late = forecast.buckets[0]?.items.filter((i) => i.late) ?? [];

  return (
    <>
      <PageHeader title="Cash Flow Forecast" intro="What you expect to be paid and to pay, week by week, with a running balance and the lowest point on the way." route="/finance/cash-flow">
        <Link href="/finance" className={actionButton}>
          Back to Finance
        </Link>
        <a href={`/api/finance/cash-flow${query({})}`} download className={actionButton}>
          Download CSV
        </a>
        <PrintButton className={actionButton} />
      </PageHeader>

      <div className="rise flex flex-wrap items-end justify-between gap-x-6 gap-y-4 rounded-2xl bg-card p-4 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] sm:p-5 print:hidden">
        <nav aria-label="Forecast view">
          <ul className="flex flex-wrap gap-2">
            <li>
              <Link href={`/finance/cash-flow${query({ view: null })}`} aria-current={view === "weeks" ? "page" : undefined} className={chip(view === "weeks")}>
                13 Weeks
              </Link>
            </li>
            <li>
              <Link href={`/finance/cash-flow${query({ view: "months" })}`} aria-current={view === "months" ? "page" : undefined} className={chip(view === "months")}>
                6 Months
              </Link>
            </li>
            <li>
              <Link href={`/finance/cash-flow${query({ unsure: countUnsure ? null : "1" })}`} aria-current={countUnsure ? "true" : undefined} className={chip(countUnsure)}>
                {countUnsure ? "Counting Unsure Invoices" : "Count Unsure Invoices"}
              </Link>
            </li>
          </ul>
        </nav>
        <form method="get" action="/finance/cash-flow" aria-label="Filter by project" className="flex flex-wrap items-end gap-3">
          {view === "months" ? <input type="hidden" name="view" value="months" /> : null}
          {countUnsure ? <input type="hidden" name="unsure" value="1" /> : null}
          <label className="grid gap-1 text-sm">
            <span className="text-muted-foreground">Project</span>
            <select name="project" defaultValue={projectId} className="h-10 max-w-[16rem] rounded-xl bg-background px-3 ring-1 ring-foreground/15 pointer-coarse:h-11">
              <option value="">All Projects</option>
              {data.projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className={chip(Boolean(projectId))}>
            Show Project
          </button>
        </form>
      </div>
      <p className={cn("mt-3 text-sm text-muted-foreground", figures)}>
        From {formatDate(today)}, by {unit.toLowerCase()}. Weeks run Monday to Sunday, Brisbane time. {projectId ? "One project is showing, so the opening balance is left out and the balance is a running net from zero." : forecast.hasOpening ? `Starting from ${wholeDollars(startCents ?? 0)}, your opening balance moved on by payments recorded since ${formatDate(opening?.date)}.` : "No opening balance is entered, so the balance is a running net from zero."}
      </p>

      <SectionNav
        label="Sections of this page"
        items={[
          { href: "#overview", label: "Overview" },
          { href: "#chart", label: "Chart" },
          { href: "#items", label: `Every Item` },
          ...(forecast.undated.length ? [{ href: "#undated", label: "Undated" }] : []),
          ...(forecast.leftOut.length ? [{ href: "#not-counted", label: "Not Counted" }] : []),
          ...(planned.length ? [{ href: "#not-yet-invoiced", label: "Not Yet Invoiced" }] : []),
          { href: "#opening-balance", label: "Opening Balance" },
          { href: "/finance", label: "Finance", page: true },
          { href: "/finance/reminders", label: "Reminders", page: true },
        ]}
      />

      <section className="rise mt-4 scroll-mt-16" aria-label="Forecast summary" id="overview">
        <FigureGrid className="lg:grid-cols-4">
          <FigureTile label={forecast.hasOpening ? "Balance Today" : "Starting From"} value={wholeDollars(forecast.startCents)} sub={forecast.hasOpening ? `From the balance at ${formatDate(opening?.date)}` : "No opening balance entered"} tone={forecast.startCents < 0 ? "warn" : undefined} />
          <FigureTile label="Money In" value={wholeDollars(forecast.totals.inCents)} sub={forecast.totals.lateInCents ? `${wholeDollars(forecast.totals.lateInCents)} of it is late` : `Over ${forecast.buckets.length} ${unit.toLowerCase()}s`} />
          <FigureTile label="Money Out" value={wholeDollars(forecast.totals.outCents)} sub={forecast.totals.lateOutCents ? `${wholeDollars(forecast.totals.lateOutCents)} of it is late` : `Over ${forecast.buckets.length} ${unit.toLowerCase()}s`} />
          <FigureTile label="Lowest Point" value={low ? wholeDollars(low.cents) : "Not Yet"} sub={low ? low.label : "Nothing to show"} tone={low && low.cents < 0 ? "warn" : undefined} />
        </FigureGrid>
        {forecast.totals.undatedInCents || forecast.totals.undatedOutCents ? (
          <p className={cn("mt-3 text-sm text-muted-foreground", figures)}>
            Not in these figures: {wholeDollars(forecast.totals.undatedInCents)} in and {wholeDollars(forecast.totals.undatedOutCents)} out with no date yet.{" "}
            <a href="#undated" className="underline underline-offset-4">
              See Undated
            </a>
          </p>
        ) : null}
      </section>

      <section className="rise mt-6 scroll-mt-16" aria-label="Forecast chart" id="chart">
        <Panel as="div" title={`${balanceName} and Cash by ${unit}`} description={`Where the ${balanceName.toLowerCase()} ends each ${unit.toLowerCase()}, with the lowest point marked, and what is expected in and out.`}>
          <CashflowChart buckets={forecast.buckets.map((b) => ({ key: b.key, label: b.label, short: b.short, inCents: b.inCents, outCents: b.outCents, netCents: b.netCents, closingCents: b.closingCents, lowest: b.lowest }))} hasOpening={forecast.hasOpening} unit={unit} />
        </Panel>
      </section>

      <section className="rise mt-6 scroll-mt-16" aria-label="Forecast items" id="items">
        <Panel as="div" title={`Every Item, ${unit} by ${unit}`} description={late.length ? `${late.length === 1 ? "1 late item is" : `${late.length} late items are`} carried into the current ${unit.toLowerCase()}, since the money has not moved yet.` : "Each amount with a link to where it comes from."} flush>
          <TableScroll label={`Forecast items by ${unit.toLowerCase()}`}>
            <table className={cn(finTable, "min-w-[52rem]")}>
              <caption className="sr-only">
                Every amount expected in and out, grouped by {unit.toLowerCase()}, with the net and the {balanceName.toLowerCase()} for each
              </caption>
              <ItemHead />
              {forecast.buckets.map((bucket) => (
                <tbody key={bucket.key}>
                  <tr className="hover:bg-transparent!">
                    <th scope="colgroup" colSpan={3} className={groupHeading}>
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="text-foreground">{bucket.label}</span>
                        <span className={cn("font-normal", figures)}>
                          {formatDate(bucket.from)} to {formatDate(bucket.to)}
                        </span>
                        {bucket.lowest ? <Pill tone={bucket.closingCents < 0 ? "warn" : "slate"}>Lowest Point</Pill> : null}
                      </span>
                    </th>
                    <td colSpan={2} className={cn(groupHeading, num, "font-normal")}>
                      Net <span className={cn("font-semibold text-foreground", bucket.netCents < 0 && "text-destructive")}>{wholeDollars(bucket.netCents)}</span>, {balanceName.toLowerCase()} <span className={cn("font-semibold text-foreground", bucket.closingCents < 0 && "text-destructive")}>{wholeDollars(bucket.closingCents)}</span>
                    </td>
                  </tr>
                  {bucket.items.length ? (
                    bucket.items.map((item) => <ItemRow key={item.id} item={item} today={today} canEdit={canEdit} />)
                  ) : (
                    <tr className="hover:bg-transparent!">
                      <td colSpan={5} className="text-muted-foreground">
                        Nothing expected.
                      </td>
                    </tr>
                  )}
                </tbody>
              ))}
            </table>
          </TableScroll>
        </Panel>
      </section>

      {forecast.undated.length ? (
        <section className="rise mt-6 scroll-mt-16" aria-label="Undated items" id="undated">
          <Panel as="div" title="Undated" description="Amounts with no date yet, so they are not in the balance. Give a project an expected date below, or add delivery dates to an order, to place them." flush>
            <ItemTable label="Undated items" items={forecast.undated} today={today} canEdit={false} />
          </Panel>
        </section>
      ) : null}

      {forecast.leftOut.length ? (
        <section className="rise mt-6 scroll-mt-16" aria-label="Receivables not counted" id="not-counted">
          <Panel as="div" title="Not Counted" description="Overdue invoices you marked Unsure or Unlikely. They stay out of the forecast until you change that or they are paid." flush>
            <ItemTable label="Invoices not counted" items={forecast.leftOut} today={today} canEdit={canEdit} />
          </Panel>
        </section>
      ) : null}

      {forecast.later.length ? (
        <section className="rise mt-6" aria-label="Later items">
          <Panel as="div" title="Later" description={`Dated after the last ${unit.toLowerCase()} shown.`} flush>
            <ItemTable label="Later items" items={forecast.later} today={today} canEdit={false} />
          </Panel>
        </section>
      ) : null}

      {planned.length ? (
        <section className="rise mt-6 scroll-mt-16" aria-label="Not yet invoiced" id="not-yet-invoiced">
          <Panel as="div" title="Not Yet Invoiced" description="What each project still has to invoice: the rest of its selections, approved variations and its design fee. Set when you expect to be paid, and it joins the forecast on that day." flush>
            <ul aria-label="Projects with amounts not yet invoiced" className="divide-y divide-border/70">
              {planned.map((p) => (
                <li key={p.projectId} className="grid gap-4 px-6 py-5 sm:px-8">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                    <Link href={`/projects/${p.projectId}/money`} className="font-medium underline-offset-4 hover:underline">
                      {p.projectName}
                    </Link>
                    <span className={cn("text-sm text-muted-foreground", figures)}>
                      {[p.stillToInvoiceCents ? `${wholeDollars(p.stillToInvoiceCents)} of selections` : null, p.variationCents ? `${wholeDollars(p.variationCents)} of variations` : null, p.designFeeCents ? `${wholeDollars(p.designFeeCents)} of design fee` : null].filter(Boolean).join(", ")}
                    </span>
                  </div>
                  {canEdit ? (
                    <ProjectPlanForm
                      projectId={p.projectId}
                      projectName={p.projectName}
                      hasDesignFee={p.designFeeCents > 0 || Boolean(p.plan?.designFeeSettled)}
                      initial={{ stillToInvoiceDate: p.plan?.stillToInvoiceDate ?? "", designFeeBalanceDate: p.plan?.designFeeBalanceDate ?? "", designFeeSettled: p.plan?.designFeeSettled ?? false }}
                    />
                  ) : null}
                </li>
              ))}
            </ul>
          </Panel>
        </section>
      ) : null}

      <section className="rise mt-6 scroll-mt-16 print:hidden" aria-label="Opening balance" id="opening-balance">
        <Panel as="div" title="Opening Balance" description="Your bank balance and the day you read it. The forecast moves it on by every payment recorded since, then runs it forward. Leave both empty to forecast a running net instead." action={opening ? <Pill tone="good">Entered</Pill> : <Pill>Not Entered</Pill>}>
          {admin ? (
            <OpeningBalanceForm initial={{ balance: opening ? (opening.cents < 0 ? `-${moneyInputValue(-opening.cents)}` : moneyInputValue(opening.cents)) : "", date: opening?.date ?? "" }} />
          ) : (
            <p className="text-muted-foreground">{opening ? `${wholeDollars(opening.cents)} as at ${formatDate(opening.date)}. A studio admin can change it.` : "A studio admin can enter the opening balance."}</p>
          )}
        </Panel>
      </section>

      <p className="mt-6 max-w-3xl text-sm leading-relaxed text-muted-foreground">
        A forecast from what is recorded here, not a bank statement. Amounts include GST, and supplier payments are at trade cost. To bring late invoices in, see{" "}
        <Link href="/finance/reminders" className="underline underline-offset-4">
          Payment Reminders
        </Link>
        .
      </p>
    </>
  );
}

function ItemHead() {
  return (
    <thead>
      <tr>
        <th scope="col" className={nameCol}>Item</th>
        <th scope="col" className="w-[11rem]">Kind</th>
        <th scope="col" className="w-[9rem]">Expected</th>
        <th scope="col" className={cn(num, moneyCol)}>Money In</th>
        <th scope="col" className={cn(num, moneyCol)}>Money Out</th>
      </tr>
    </thead>
  );
}

function ItemTable({ label, items, today, canEdit }: { label: string; items: (FlowItem & { reason?: string })[]; today: string; canEdit: boolean }) {
  return (
    <TableScroll label={label}>
      <table className={cn(finTable, "min-w-[52rem]")}>
        <caption className="sr-only">{label}</caption>
        <ItemHead />
        <tbody>
          {items.map((item) => (
            <ItemRow key={item.id} item={item} today={today} canEdit={canEdit} note={item.reason} />
          ))}
        </tbody>
      </table>
    </TableScroll>
  );
}

function ItemRow({ item, today, canEdit, note }: { item: FlowItem | PlacedItem; today: string; canEdit: boolean; note?: string }) {
  const late = "late" in item && item.late;
  const overdueInvoice = item.kind === "invoice" && item.invoiceId && item.dueDate && item.dueDate < today;
  const moved = item.dueDate && item.date && item.date !== item.dueDate;
  const amount = <span className="font-medium">{dollarsAndCents(item.amountCents)}</span>;
  return (
    <>
      <tr>
        <th scope="row">
          <Link href={item.href} className="font-medium underline-offset-4 hover:underline">
            {item.label}
          </Link>
          <span className="block text-xs text-muted-foreground">{item.projectName}</span>
        </th>
        <td>
          <span className="flex flex-wrap items-center gap-1.5">
            {flowKindLabels[item.kind]}
            {late ? <span className="font-medium text-destructive">Late</span> : null}
            {note ? <span className="text-muted-foreground">{note}</span> : null}
            {overdueInvoice && !note && item.likelihood ? <span className="text-muted-foreground">{likelihoodLabel(item.likelihood)}</span> : null}
          </span>
        </td>
        <td className={figures}>
          {item.date ? formatDate(item.date) : <span className="text-muted-foreground">No Date Yet</span>}
          {moved ? <span className="block text-xs text-muted-foreground">Was due {formatDate(item.dueDate)}</span> : null}
          {late && item.date ? <span className="block text-xs text-destructive">{lateText(item.date, today)}</span> : null}
        </td>
        <td className={num}>{item.direction === "in" ? amount : null}</td>
        <td className={num}>{item.direction === "out" ? amount : null}</td>
      </tr>
      {overdueInvoice && canEdit ? (
        <tr className="hover:bg-transparent! print:hidden">
          <td colSpan={5} className="pt-0!">
            <ExpectationForm invoiceId={item.invoiceId!} name={item.label} initial={{ expectedDate: moved && item.date && item.date >= today ? item.date : "", likelihood: item.likelihood ?? "likely" }} />
          </td>
        </tr>
      ) : null}
    </>
  );
}
