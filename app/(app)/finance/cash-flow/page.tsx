import type { Metadata } from "next";
import Link from "next/link";
import { CashflowChart } from "@/components/finance/cashflow-chart";
import { ExpectationForm, OpeningBalanceForm, ProjectPlanForm } from "@/components/finance/cashflow-forms";
import { PageHeader } from "@/components/shell/page-header";
import { Panel, Pill, Stat, StatGrid } from "@/components/ui/panel";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { flowKindLabels, lateText, likelihoodLabel, type FlowItem, type PlacedItem } from "@/lib/finance/cashflow";
import { studioForecast } from "@/lib/finance/cashflow-queries";
import { formatDate } from "@/lib/format";
import { formatMoney, moneyInputValue } from "@/lib/pricing/money";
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
        <Link href="/finance" className="inline-flex h-11 items-center rounded-full px-4 ring-1 ring-foreground/10 transition-colors hover:bg-card pointer-fine:h-10">
          Back to Finance
        </Link>
        <a href={`/api/finance/cash-flow${query({})}`} download className="inline-flex h-11 items-center rounded-full px-4 ring-1 ring-foreground/10 transition-colors hover:bg-card pointer-fine:h-10">
          Download CSV
        </a>
      </PageHeader>

      <div className="rise flex flex-wrap items-end justify-between gap-x-6 gap-y-4 rounded-2xl bg-card p-4 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] sm:p-5">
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
      <p className="mt-3 text-sm text-muted-foreground">
        From {formatDate(today)}, by {unit.toLowerCase()}. Weeks run Monday to Sunday, Brisbane time. {projectId ? "One project is showing, so the opening balance is left out and the balance is a running net from zero." : forecast.hasOpening ? `Starting from ${formatMoney(startCents)}, your opening balance moved on by payments recorded since ${formatDate(opening?.date)}.` : "No opening balance is entered, so the balance is a running net from zero."}
      </p>

      <section className="rise mt-8" aria-label="Forecast summary">
        <StatGrid className="grid-cols-2 lg:grid-cols-4">
          <Stat label={forecast.hasOpening ? "Balance Today" : "Starting From"} value={formatMoney(forecast.startCents)} sub={forecast.hasOpening ? `From the balance at ${formatDate(opening?.date)}` : "No opening balance"} tone={forecast.startCents < 0 ? "warn" : undefined} />
          <Stat label="Money In" value={formatMoney(forecast.totals.inCents)} sub={forecast.totals.lateInCents ? `${formatMoney(forecast.totals.lateInCents)} of it is late` : `Over ${forecast.buckets.length} ${unit.toLowerCase()}s`} />
          <Stat label="Money Out" value={formatMoney(forecast.totals.outCents)} sub={forecast.totals.lateOutCents ? `${formatMoney(forecast.totals.lateOutCents)} of it is late` : `Over ${forecast.buckets.length} ${unit.toLowerCase()}s`} />
          <Stat label="Lowest Point" value={low ? formatMoney(low.cents) : "Not Yet"} sub={low ? low.label : "Nothing to show"} tone={low && low.cents < 0 ? "warn" : undefined} />
        </StatGrid>
        {forecast.totals.undatedInCents || forecast.totals.undatedOutCents ? (
          <p className="mt-3 text-sm text-muted-foreground">
            Not in these figures: {formatMoney(forecast.totals.undatedInCents)} in and {formatMoney(forecast.totals.undatedOutCents)} out with no date yet.{" "}
            <a href="#undated" className="underline underline-offset-4">
              See Undated
            </a>
          </p>
        ) : null}
      </section>

      <section className="rise mt-6" aria-label="Forecast chart">
        <Panel as="div" title={`${balanceName} and Cash by ${unit}`} description={`Where the ${balanceName.toLowerCase()} ends each ${unit.toLowerCase()}, with the lowest point marked, and what is expected in and out.`}>
          <CashflowChart buckets={forecast.buckets.map((b) => ({ key: b.key, label: b.label, short: b.short, inCents: b.inCents, outCents: b.outCents, netCents: b.netCents, closingCents: b.closingCents, lowest: b.lowest }))} hasOpening={forecast.hasOpening} unit={unit} />
        </Panel>
      </section>

      <section className="rise mt-6" aria-label="Forecast items">
        <Panel as="div" title={`Every Item, ${unit} by ${unit}`} description={late.length ? `${late.length === 1 ? "1 late item is" : `${late.length} late items are`} carried into the current ${unit.toLowerCase()}, since the money has not moved yet.` : "Each amount with a link to where it comes from."} flush>
          {forecast.buckets.map((bucket) => (
            <div key={bucket.key} className="border-b border-border/70 last:border-b-0">
              <h3 className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 bg-background/50 px-6 py-3 sm:px-8">
                <span className="flex flex-wrap items-center gap-2 font-sans text-sm font-semibold">
                  {bucket.label}
                  <span className="font-normal text-muted-foreground">
                    {formatDate(bucket.from)} to {formatDate(bucket.to)}
                  </span>
                  {bucket.lowest ? <Pill tone={bucket.closingCents < 0 ? "warn" : "slate"}>Lowest Point</Pill> : null}
                </span>
                <span className="font-sans text-sm font-normal text-muted-foreground">
                  Net <span className={cn("font-medium text-foreground", bucket.netCents < 0 && "text-destructive")}>{formatMoney(bucket.netCents)}</span>, {balanceName.toLowerCase()} <span className={cn("font-medium text-foreground", bucket.closingCents < 0 && "text-destructive")}>{formatMoney(bucket.closingCents)}</span>
                </span>
              </h3>
              {bucket.items.length ? (
                <ul aria-label={`Items in ${bucket.label}`} className="divide-y divide-border/70">
                  {bucket.items.map((item) => (
                    <ItemRow key={item.id} item={item} today={today} canEdit={canEdit} />
                  ))}
                </ul>
              ) : (
                <p className="px-6 py-3 text-sm text-muted-foreground sm:px-8">Nothing expected.</p>
              )}
            </div>
          ))}
        </Panel>
      </section>

      {forecast.undated.length ? (
        <section className="rise mt-6 scroll-mt-6" aria-label="Undated items" id="undated">
          <Panel as="div" title="Undated" description="Amounts with no date yet, so they are not in the balance. Give a project an expected date below, or add delivery dates to an order, to place them." flush>
            <ul aria-label="Undated items" className="divide-y divide-border/70">
              {forecast.undated.map((item) => (
                <ItemRow key={item.id} item={item} today={today} canEdit={false} />
              ))}
            </ul>
          </Panel>
        </section>
      ) : null}

      {forecast.leftOut.length ? (
        <section className="rise mt-6" aria-label="Receivables not counted">
          <Panel as="div" title="Not Counted" description="Overdue invoices you marked Unsure or Unlikely. They stay out of the forecast until you change that or they are paid." flush>
            <ul aria-label="Invoices not counted" className="divide-y divide-border/70">
              {forecast.leftOut.map((item) => (
                <ItemRow key={item.id} item={item} today={today} canEdit={canEdit} note={item.reason} />
              ))}
            </ul>
          </Panel>
        </section>
      ) : null}

      {forecast.later.length ? (
        <section className="rise mt-6" aria-label="Later items">
          <Panel as="div" title="Later" description={`Dated after the last ${unit.toLowerCase()} shown.`} flush>
            <ul aria-label="Later items" className="divide-y divide-border/70">
              {forecast.later.map((item) => (
                <ItemRow key={item.id} item={item} today={today} canEdit={false} />
              ))}
            </ul>
          </Panel>
        </section>
      ) : null}

      {planned.length ? (
        <section className="rise mt-6" aria-label="Not yet invoiced">
          <Panel as="div" title="Not Yet Invoiced" description="What each project still has to invoice: the rest of its selections, approved variations and its design fee. Set when you expect to be paid, and it joins the forecast on that day." flush>
            <ul aria-label="Projects with amounts not yet invoiced" className="divide-y divide-border/70">
              {planned.map((p) => (
                <li key={p.projectId} className="grid gap-4 px-6 py-5 sm:px-8">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                    <Link href={`/projects/${p.projectId}/money`} className="font-medium underline-offset-4 hover:underline">
                      {p.projectName}
                    </Link>
                    <span className="text-sm text-muted-foreground">
                      {[p.stillToInvoiceCents ? `${formatMoney(p.stillToInvoiceCents)} of selections` : null, p.variationCents ? `${formatMoney(p.variationCents)} of variations` : null, p.designFeeCents ? `${formatMoney(p.designFeeCents)} of design fee` : null].filter(Boolean).join(", ")}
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

      <section className="rise mt-6 scroll-mt-6" aria-label="Opening balance" id="opening-balance">
        <Panel as="div" title="Opening Balance" description="Your bank balance and the day you read it. The forecast moves it on by every payment recorded since, then runs it forward. Leave both empty to forecast a running net instead." action={opening ? <Pill tone="good">Entered</Pill> : <Pill>Not Entered</Pill>}>
          {admin ? (
            <OpeningBalanceForm initial={{ balance: opening ? (opening.cents < 0 ? `-${moneyInputValue(-opening.cents)}` : moneyInputValue(opening.cents)) : "", date: opening?.date ?? "" }} />
          ) : (
            <p className="text-muted-foreground">{opening ? `${formatMoney(opening.cents)} as at ${formatDate(opening.date)}. A studio admin can change it.` : "A studio admin can enter the opening balance."}</p>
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

function ItemRow({ item, today, canEdit, note }: { item: FlowItem | PlacedItem; today: string; canEdit: boolean; note?: string }) {
  const late = "late" in item && item.late;
  const overdueInvoice = item.kind === "invoice" && item.invoiceId && item.dueDate && item.dueDate < today;
  const moved = item.dueDate && item.date && item.date !== item.dueDate;
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-6 py-3.5 sm:px-8">
      <span className="min-w-0">
        <Link href={item.href} className="font-medium underline-offset-4 hover:underline">
          {item.label}
        </Link>
        <span className="block text-sm text-muted-foreground">
          {flowKindLabels[item.kind]}, {item.projectName}
          {item.date ? `, ${moved ? "expected" : "due"} ${formatDate(item.date)}` : ", no date yet"}
          {moved ? `, was due ${formatDate(item.dueDate)}` : ""}
          {late && item.date ? `, ${lateText(item.date, today)}` : ""}
        </span>
      </span>
      <span className="flex flex-wrap items-center gap-2">
        {late ? <Pill tone="warn">Late</Pill> : null}
        {note ? <Pill>{note}</Pill> : null}
        {overdueInvoice && !note && item.likelihood ? <Pill>{likelihoodLabel(item.likelihood)}</Pill> : null}
        <Pill tone={item.direction === "in" ? "sage" : "clay"}>{item.direction === "in" ? "Money In" : "Money Out"}</Pill>
        <span className="ml-1 font-medium">{formatMoney(item.amountCents)}</span>
      </span>
      {overdueInvoice && canEdit ? <ExpectationForm invoiceId={item.invoiceId!} name={item.label} initial={{ expectedDate: moved && item.date && item.date >= today ? item.date : "", likelihood: item.likelihood ?? "likely" }} /> : null}
    </li>
  );
}
