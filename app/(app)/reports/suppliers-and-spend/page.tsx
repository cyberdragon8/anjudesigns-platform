import type { Metadata } from "next";
import { BarList } from "@/components/reports/bar-list";
import { FigureGrid, FigureTile } from "@/components/reports/figure-tile";
import { ReportFrame } from "@/components/reports/report-frame";
import { ReportTableBlock, withoutComparison } from "@/components/reports/report-tables";
import { Panel } from "@/components/ui/panel";
import { openReport, type ReportSearch } from "@/lib/reports/context";
import { suppliersReport } from "@/lib/reports/suppliers";
import { wholeMoney } from "@/lib/reports/table";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Suppliers and Spend Report" };

export default async function SuppliersReportPage({ searchParams }: { searchParams: Promise<ReportSearch> }) {
  const params = await searchParams;
  const { definition, input, compare } = await openReport("suppliers-and-spend", params);
  const report = await suppliersReport(input);
  const figures = compare ? report.figures : withoutComparison(report.figures);
  const links = { slug: "suppliers-and-spend", input, compare, sort: params.sort, dir: params.dir };
  // The eight largest by trade cost, and the rest together.
  const top = report.chart.filter((c) => c.value > 0);
  const bars = top.length > 8 ? [...top.slice(0, 7), { key: "other", label: `${top.length - 7} Others`, value: top.slice(7).reduce((s, c) => s + c.value, 0) }] : top;

  return (
    <ReportFrame definition={definition!} input={input} compare={compare}>
      <section aria-label="Headline figures">
        <FigureGrid className="lg:grid-cols-3">
          {figures.map((f) => (
            <FigureTile key={f.label} figure={f} />
          ))}
        </FigureGrid>
      </section>

      <section aria-label="Trade cost by supplier" className="rise break-inside-avoid-page">
        <Panel as="div" title="Trade Cost by Supplier" description="What the products chosen in the period cost the studio from each supplier, before GST.">
          {bars.length ? (
            <BarList label="Trade cost by supplier" accent="ochre" bars={bars.map((b) => ({ key: b.key, label: b.label, value: b.value, display: wholeMoney(b.value), href: b.key === "other" ? undefined : `/suppliers/${b.key}` }))} />
          ) : (
            <p className="text-muted-foreground">No products were chosen in this period.</p>
          )}
        </Panel>
      </section>

      <ReportTableBlock
        table={report.tables[0]}
        links={links}
        footnote="Reply time runs from sending a stock check or order to the supplier's first reply, by email or pasted in. Delivery dates are not recorded yet, so the time from order to delivery cannot be shown. Margin and discount count only products with a price."
      />
      <ReportTableBlock table={report.tables[1]} links={links} />
    </ReportFrame>
  );
}
