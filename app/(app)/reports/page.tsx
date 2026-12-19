import { ArrowUpRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PeriodSwitcher } from "@/components/finance/period-switcher";
import { DeltaLine } from "@/components/reports/figure-tile";
import { PrintButton } from "@/components/reports/print-button";
import { Sparkline } from "@/components/reports/sparkline";
import { SummaryEmailSwitch } from "@/components/reports/summary-email-switch";
import { PageHeader } from "@/components/shell/page-header";
import { Panel, quietButton } from "@/components/ui/panel";
import { can } from "@/lib/auth/permissions";
import { formatDate } from "@/lib/format";
import { builders } from "@/lib/reports/build";
import { reportsFor, type ReportDefinition } from "@/lib/reports/catalogue";
import { openReport, type ReportSearch } from "@/lib/reports/context";
import { monthlyEmailOn } from "@/lib/reports/email-preference";
import { periodQuery } from "@/lib/reports/periods";
import { wholeMoney } from "@/lib/reports/table";
import type { Headline, ReportInput } from "@/lib/reports/types";
import { cn } from "@/lib/utils";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Reports" };

// A card's figure for the hub. A report that fails to load shows a short note instead of stopping the page.
async function headlineFor(definition: ReportDefinition, input: ReportInput): Promise<Headline | null> {
  const build = builders[definition.slug];
  if (!build) return null;
  try {
    return (await build(input)).headline;
  } catch (error) {
    console.error(`Report headline failed: ${definition.slug}`, error);
    return null;
  }
}

// The lead card is wider, and the last card stretches, so every row of the grid is full at two and three across.
function cardSpans(count: number, lead: boolean) {
  const mdLead = lead && count % 2 === 1;
  const xlLead = lead && ((count + 1) % 3 === 0 || (count % 3 !== 0 && (count + 1) % 3 === 2));
  const mdLeft = (count + (mdLead ? 1 : 0)) % 2;
  const xlLeft = (count + (xlLead ? 1 : 0)) % 3;
  return {
    featured: mdLead || xlLead,
    first: cn(mdLead && "md:col-span-2", xlLead ? "xl:col-span-2" : mdLead && "xl:col-span-1"),
    last: cn(mdLeft === 1 && "md:col-span-2", xlLeft === 2 ? "xl:col-span-2" : xlLeft === 1 ? "xl:col-span-3" : mdLeft === 1 && "xl:col-span-1"),
  };
}

export default async function ReportsPage({ searchParams }: { searchParams: Promise<ReportSearch> }) {
  const params = await searchParams;
  const { ctx, actor, input } = await openReport(null, params);
  // Only reports this person may open, and only those that are built. Leads and Proposals is listed in
  // lib/reports/catalogue.ts but not ready, so it has no card until its report is built.
  const list = reportsFor(actor);
  const isAdmin = can(actor, "studio.manage_team");
  const [headlines, emailOn] = await Promise.all([Promise.all(list.map((r) => headlineFor(r, input))), isAdmin ? monthlyEmailOn(ctx.studio.id, ctx.user.id) : Promise.resolve(false)]);
  const { period, comparison } = input;
  const query = periodQuery(period);
  const spans = cardSpans(list.length, list[0]?.slug === "studio-performance");

  return (
    <>
      <PageHeader title="Reports" intro="How the studio is doing, report by report. Each card shows its headline for the period and how it moved, and opens the full report." route="/reports">
        {can(actor, "projects.view_costs") ? (
          <Link href="/finance/cash-flow" className={cn(quietButton, "print:hidden")}>
            Cash Flow Forecast
          </Link>
        ) : null}
        <PrintButton className={cn(quietButton, "gap-2 print:hidden")} />
      </PageHeader>

      <PeriodSwitcher period={period} basePath="/reports" className="print:hidden" />
      <p className="mt-3 text-sm text-muted-foreground">
        <span className="font-medium text-foreground">{period.label}</span>, {formatDate(period.from)} to {formatDate(period.to)}. Changes compare with {comparison.label}
        {comparison.partial ? ", the same number of days" : ""}. The small lines show the last twelve months.
      </p>

      <ul aria-label="Reports" className="rise mt-8 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {list.map((report, i) => {
          const h = headlines[i];
          const featured = i === 0 && spans.featured;
          return (
            <li key={report.slug} className={cn(i === 0 && spans.first, i === list.length - 1 && i > 0 && spans.last)}>
              <Link href={`/reports/${report.slug}?${query}`} className="card-link group flex h-full flex-col rounded-2xl bg-card p-6 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] sm:p-7">
                <span className="flex items-start justify-between gap-4">
                  <span className="font-heading text-[1.6rem] leading-tight">{report.title}</span>
                  <ArrowUpRight aria-hidden className="mt-1 size-5 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground" strokeWidth={1.6} />
                </span>
                <span className="mt-1.5 max-w-xl text-sm leading-relaxed text-muted-foreground">{report.question}</span>
                {h ? (
                  <span className="mt-auto flex flex-wrap items-end justify-between gap-x-6 gap-y-3 pt-6">
                    <span className="min-w-0">
                      <span className="block text-sm text-muted-foreground">{h.label}</span>
                      <span className={cn("mt-1 block font-heading leading-none", featured ? "text-[2.6rem]" : "text-[2.1rem]")}>{h.value}</span>
                      {h.delta ? <DeltaLine as="span" delta={h.delta} kind={h.deltaKind} upIsGood={h.upIsGood} against={h.previous ? `${h.deltaKind === "count" ? "from" : "on"} ${h.previous}` : undefined} className="mt-2" /> : null}
                      {h.note ? <span className="mt-1.5 block text-xs text-muted-foreground">{h.note}</span> : null}
                    </span>
                    {h.trend ? <Sparkline decorative values={h.trend} labels={h.trendLabels} label={h.label} format={(v) => (h.trendKind === "money" ? wholeMoney(v) : v.toLocaleString("en-AU"))} className={featured ? "h-14 w-[13rem]" : undefined} /> : null}
                  </span>
                ) : (
                  <span className="mt-auto pt-6 text-sm text-muted-foreground">The figures could not be loaded just now. Open the report to try again.</span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>

      {isAdmin ? (
        <section aria-label="Monthly summary email" className="rise mt-10 print:hidden">
          <Panel
            as="div"
            title="Monthly Summary Email"
            description="On the first of each month, studio admins get last month's headline figures by email, with a link back here. This switch is for you only."
            action={<SummaryEmailSwitch initialOn={emailOn} />}
          />
        </section>
      ) : null}
    </>
  );
}
