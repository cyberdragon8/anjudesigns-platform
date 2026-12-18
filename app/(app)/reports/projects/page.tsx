import type { Metadata } from "next";
import Link from "next/link";
import { BarList } from "@/components/reports/bar-list";
import { FigureGrid, FigureTile } from "@/components/reports/figure-tile";
import { ReportFrame } from "@/components/reports/report-frame";
import { ReportTableBlock, withoutComparison } from "@/components/reports/report-tables";
import { Panel } from "@/components/ui/panel";
import { openReport, type ReportSearch } from "@/lib/reports/context";
import { formatDays } from "@/lib/reports/figures";
import { periodQuery } from "@/lib/reports/periods";
import { projectsReport } from "@/lib/reports/projects";
import { stageAccent } from "@/lib/ui/accents";
import { cn } from "@/lib/utils";
import { stageLabel, stages } from "@/lib/validation/projects";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Projects Report" };

export default async function ProjectsReportPage({ searchParams }: { searchParams: Promise<ReportSearch> }) {
  const params = await searchParams;
  const { definition, input, compare } = await openReport("projects", params);
  const stage = stages.some((s) => s.value === params.stage) ? params.stage : undefined;
  const report = await projectsReport(input, { stage });
  const figures = compare ? report.figures : withoutComparison(report.figures);
  const keep = { stage };
  const links = { slug: "projects", input, compare, keep, sort: params.sort, dir: params.dir };
  const stageHref = (value?: string) => `/reports/projects?${periodQuery(input.period, { stage: value, compare: compare ? undefined : "off" })}`;
  const averages = stages.filter((s) => s.value !== "complete").map((s) => ({ ...s, days: report.averages[s.value] }));

  return (
    <ReportFrame definition={definition!} input={input} compare={compare} keep={keep}>
      <section aria-label="Headline figures">
        <FigureGrid className="lg:grid-cols-3">
          {figures.map((f) => (
            <FigureTile key={f.label} figure={f} />
          ))}
        </FigureGrid>
      </section>

      <nav aria-label="Filter by stage" className="rise print:hidden">
        <ul className="flex flex-wrap gap-2">
          {[{ value: undefined, label: "All Stages" }, ...stages].map((s) => {
            const active = stage === s.value;
            return (
              <li key={s.label}>
                <Link
                  href={stageHref(s.value)}
                  aria-current={active ? "page" : undefined}
                  scroll={false}
                  className={cn("inline-flex h-10 items-center rounded-full px-4 text-sm font-medium transition-colors pointer-coarse:h-11", active ? "bg-foreground text-background" : "bg-card ring-1 ring-inset ring-foreground/15 hover:ring-foreground/35")}
                >
                  {s.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <ReportTableBlock table={report.tables[0]} links={links} footnote="On Time: Late means the target date has passed. At Risk means the target date is within 30 days and the project has not reached Ordering, or is within 7 days. Margin So Far compares invoices with supplier bills, so it settles as bills arrive." />

      <section aria-label="Where the time goes" className="rise break-inside-avoid-page">
        <Panel as="div" title="Where the Time Goes" description={`The average days these projects spent at each stage${stage ? `, for projects now at ${stageLabel(stage)}` : ""}. Worked out from stage changes, so a project only counts at stages it has reached.`}>
          {averages.some((a) => a.days != null) ? (
            <BarList
              label="Average days at each stage"
              bars={averages.map((a) => ({ key: a.value, label: a.label, value: a.days ?? 0, display: a.days == null ? "None Yet" : formatDays(a.days), accent: stageAccent[a.value] ?? "slate" }))}
            />
          ) : (
            <p className="text-muted-foreground">No stage times to show yet.</p>
          )}
        </Panel>
      </section>

      <ReportTableBlock table={report.tables[1]} links={links} />
    </ReportFrame>
  );
}
