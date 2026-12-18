import type { Metadata } from "next";
import { FigureGrid, FigureTile } from "@/components/reports/figure-tile";
import { ReportFrame } from "@/components/reports/report-frame";
import { ReportTableBlock, withoutComparison } from "@/components/reports/report-tables";
import { Panel } from "@/components/ui/panel";
import { openReport, type ReportSearch } from "@/lib/reports/context";
import { decisionsReport } from "@/lib/reports/decisions";
import { cn } from "@/lib/utils";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Client Decisions Report" };

export default async function ClientDecisionsPage({ searchParams }: { searchParams: Promise<ReportSearch> }) {
  const params = await searchParams;
  const { definition, input, compare } = await openReport("client-decisions", params);
  const report = await decisionsReport(input);
  const figures = compare ? report.figures : withoutComparison(report.figures);
  const links = { slug: "client-decisions", input, compare, sort: params.sort, dir: params.dir };
  const { approved, declined, waiting } = report.outcome;
  const answered = approved + declined;

  return (
    <ReportFrame definition={definition!} input={input} compare={compare}>
      <section aria-label="Headline figures">
        <FigureGrid fill="lg" className="lg:grid-cols-5">
          {figures.map((f) => (
            <FigureTile key={f.label} figure={f} />
          ))}
        </FigureGrid>
      </section>

      <section aria-label="How clients answered" className="rise break-inside-avoid-page">
        <Panel as="div" title="How Clients Answered" description="Decisions made in the period, with the latest answer on each item counting once. Waiting is as of today.">
          {answered ? (
            <>
              {/* One whole split in two, each part's share printed on it where it fits. A part at zero draws nothing. */}
              <div role="img" aria-label={`${approved} approved and ${declined} changes asked for`} className="flex h-7 gap-[2px]">
                {[
                  { key: "approved", count: approved, fill: "bg-slate", name: "Approved" },
                  { key: "declined", count: declined, fill: "bg-clay", name: "Changes asked for" },
                ]
                  .filter((part) => part.count > 0)
                  .map((part) => (
                    <span key={part.key} title={`${part.name}: ${part.count}`} className={cn("flex min-w-1 items-center overflow-hidden rounded-[4px] text-xs font-semibold text-white dark:text-[#1c1a18]", part.fill)} style={{ width: `${(part.count / answered) * 100}%` }}>
                      {part.count / answered >= 0.15 ? <span className="px-2.5">{Math.round((part.count * 100) / answered)}%</span> : null}
                    </span>
                  ))}
              </div>
              <ul aria-label="Chart key" className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm">
                <li className="flex items-center gap-2">
                  <span aria-hidden className="size-3.5 rounded-[3px] bg-slate" />
                  Approved, {approved}
                </li>
                <li className="flex items-center gap-2">
                  <span aria-hidden className="size-3.5 rounded-[3px] bg-clay" />
                  Changes Asked For, {declined}
                </li>
                <li className="text-muted-foreground">Still Waiting, {waiting}</li>
              </ul>
            </>
          ) : (
            <p className="text-muted-foreground">No decisions were made in this period. {waiting ? `${waiting} items are waiting on clients today.` : ""}</p>
          )}
        </Panel>
      </section>

      {report.tables.map((table) => (
        <ReportTableBlock key={table.key} table={table} links={links} />
      ))}
    </ReportFrame>
  );
}
