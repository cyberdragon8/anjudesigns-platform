import type { Metadata } from "next";
import { FigureGrid, FigureTile } from "@/components/reports/figure-tile";
import { MiniColumns } from "@/components/reports/mini-columns";
import { ReportFrame } from "@/components/reports/report-frame";
import { ReportTableBlock, withoutComparison } from "@/components/reports/report-tables";
import { Panel } from "@/components/ui/panel";
import { aiReport } from "@/lib/reports/ai";
import { openReport, type ReportSearch } from "@/lib/reports/context";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Assistant Usage Report" };

export default async function AiUsagePage({ searchParams }: { searchParams: Promise<ReportSearch> }) {
  const params = await searchParams;
  const { definition, input, compare } = await openReport("ai-usage", params);
  const report = await aiReport(input);
  const figures = compare ? report.figures : withoutComparison(report.figures);
  const links = { slug: "ai-usage", input, compare, sort: params.sort, dir: params.dir };

  return (
    <ReportFrame definition={definition!} input={input} compare={compare}>
      <section aria-label="Headline figures">
        <FigureGrid fill="lg" className="lg:grid-cols-5">
          {figures.map((f) => (
            <FigureTile key={f.label} figure={f} />
          ))}
        </FigureGrid>
      </section>

      <section aria-label="The last twelve months" className="rise break-inside-avoid-page">
        <Panel as="div" title="The Last Twelve Months" description="The four things the AI does most, month by month. Each has its own scale.">
          <MiniColumns series={report.series.slice(0, 4)} months={report.trendMonths} />
        </Panel>
      </section>

      <ReportTableBlock
        table={report.tables[0]}
        links={links}
        footnote="Only finished work counts: renders that are ready, schemes that were proposed, and documents, plans, site visits and images that were read. Ask AI questions are counted from 18 December 2026, when the count started."
      />
    </ReportFrame>
  );
}
