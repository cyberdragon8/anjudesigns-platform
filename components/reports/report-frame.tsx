import Link from "next/link";
import type { ReactNode } from "react";
import { PeriodSwitcher } from "@/components/finance/period-switcher";
import { Breadcrumbs } from "@/components/shell/breadcrumbs";
import { HelpLink } from "@/components/shell/page-header";
import { quietButton } from "@/components/ui/panel";
import { formatDate } from "@/lib/format";
import type { ReportDefinition } from "@/lib/reports/catalogue";
import { periodQuery } from "@/lib/reports/periods";
import type { ReportInput } from "@/lib/reports/types";
import { cn } from "@/lib/utils";
import { PrintButton } from "./print-button";

/**
 * The frame every report shares: where it sits, its title and question, Print, the period (kept in the page
 * address), the comparison and its switch, then the report. Printing leaves out the menus and the controls.
 */
export function ReportFrame({ definition, input, compare, keep = {}, children }: { definition: ReportDefinition; input: ReportInput; compare: boolean; keep?: Record<string, string | undefined>; children: ReactNode }) {
  const base = `/reports/${definition.slug}`;
  const { period, comparison } = input;
  const extra = Object.fromEntries(Object.entries({ ...keep, compare: compare ? undefined : "off" }).filter((e): e is [string, string] => Boolean(e[1])));
  const toggle = `${base}?${periodQuery(period, { ...keep, compare: compare ? "off" : undefined })}`;

  return (
    <div data-report={definition.slug}>
      <Breadcrumbs items={[{ label: "Reports", href: `/reports?${periodQuery(period)}` }, { label: definition.title }]} className="print:hidden" />
      <header className="rise mb-8 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div className="min-w-0 max-w-3xl">
          <p className="eyebrow mb-3">Report</p>
          <h1 className="text-[2.4rem] leading-[1.05] sm:text-5xl">{definition.title}</h1>
          <p className="mt-3 max-w-2xl text-[17px] leading-relaxed text-muted-foreground">{definition.question}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-sm print:hidden">
          <PrintButton className={cn(quietButton, "gap-2")} />
          <HelpLink route={base} />
        </div>
      </header>

      <PeriodSwitcher period={period} basePath={base} extra={extra} className="print:hidden" />
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-sm text-muted-foreground">
        <p>
          <span className="font-medium text-foreground">{period.label}</span>, {formatDate(period.from)} to {formatDate(period.to)}.
          {compare ? ` Compared with ${comparison.label}${comparison.partial ? ", the same number of days" : ""}.` : null}
        </p>
        <Link href={toggle} scroll={false} className="inline-flex min-h-11 items-center underline underline-offset-4 hover:text-foreground pointer-fine:min-h-0 print:hidden">
          {compare ? "Hide the Comparison" : "Compare With the Previous Period"}
        </Link>
      </div>

      <div className="mt-8 flex flex-col gap-6">{children}</div>
    </div>
  );
}
