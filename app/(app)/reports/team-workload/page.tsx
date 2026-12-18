import type { Metadata } from "next";
import { BarList } from "@/components/reports/bar-list";
import { FigureGrid, FigureTile } from "@/components/reports/figure-tile";
import { ReportFrame } from "@/components/reports/report-frame";
import { ReportTableBlock, withoutComparison } from "@/components/reports/report-tables";
import { Panel } from "@/components/ui/panel";
import { openReport, type ReportSearch } from "@/lib/reports/context";
import { teamReport } from "@/lib/reports/team";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Team Workload Report" };

export default async function TeamWorkloadPage({ searchParams }: { searchParams: Promise<ReportSearch> }) {
  const params = await searchParams;
  const { definition, input, compare } = await openReport("team-workload", params);
  const report = await teamReport(input);
  const figures = compare ? report.figures : withoutComparison(report.figures);
  const links = { slug: "team-workload", input, compare, sort: params.sort, dir: params.dir };

  return (
    <ReportFrame definition={definition!} input={input} compare={compare}>
      <section aria-label="Headline figures">
        <FigureGrid className="lg:grid-cols-4">
          {figures.map((f) => (
            <FigureTile key={f.label} figure={f} />
          ))}
        </FigureGrid>
      </section>

      <section aria-label="Running projects by person" className="rise break-inside-avoid-page">
        <Panel as="div" title="Running Projects by Person" description="How many projects still running each person created or worked on in the period. A project can count for more than one person.">
          {report.people.length ? (
            <BarList label="Running projects by person" accent="olive" bars={report.people.map((p) => ({ key: p.name, label: p.name, value: p.active, display: String(p.active) }))} />
          ) : (
            <p className="text-muted-foreground">Nobody in the studio team yet.</p>
          )}
        </Panel>
      </section>

      {report.tables.map((table) => (
        <ReportTableBlock key={table.key} table={table} links={links} />
      ))}
    </ReportFrame>
  );
}
