import type { Metadata } from "next";
import { FigureGrid, FigureTile } from "@/components/reports/figure-tile";
import { ReportFrame } from "@/components/reports/report-frame";
import { ReportTableBlock, withoutComparison } from "@/components/reports/report-tables";
import { SplitBars } from "@/components/reports/split-bars";
import { Panel } from "@/components/ui/panel";
import { openReport, type ReportSearch } from "@/lib/reports/context";
import { productsReport } from "@/lib/reports/products";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Products and Categories Report" };

export default async function ProductsReportPage({ searchParams }: { searchParams: Promise<ReportSearch> }) {
  const params = await searchParams;
  const { definition, input, compare } = await openReport("products-and-categories", params);
  const report = await productsReport(input);
  const figures = compare ? report.figures : withoutComparison(report.figures);
  const links = { slug: "products-and-categories", input, compare, sort: params.sort, dir: params.dir };
  const [products, categories, brands, repeat] = report.tables;

  return (
    <ReportFrame definition={definition!} input={input} compare={compare}>
      <section aria-label="Headline figures">
        <FigureGrid fill="lg" className="lg:grid-cols-5">
          {figures.map((f) => (
            <FigureTile key={f.label} figure={f} />
          ))}
        </FigureGrid>
      </section>

      <section aria-label="Client price by category" className="rise break-inside-avoid-page">
        <Panel as="div" title="Where the Margin Is, by Category" description="Each category's client price before GST, split into the trade cost paid to suppliers and the margin the studio keeps. The six largest categories, then the rest together.">
          {report.categories.length ? (
            <SplitBars label="Client price by category" rows={report.categories.map((c) => ({ key: c.key, label: c.label, costCents: c.costExGstCents, marginCents: c.marginExGstCents }))} />
          ) : (
            <p className="text-muted-foreground">No products were chosen in this period.</p>
          )}
        </Panel>
      </section>

      <ReportTableBlock table={products} links={links} footnote="A product counts in the period when it was added to the item it is chosen for. Prices are worked out the way each project prices its items." />
      <div className="grid items-start gap-6 xl:grid-cols-2">
        <ReportTableBlock table={categories} links={links} />
        <ReportTableBlock table={brands} links={links} />
      </div>
      <ReportTableBlock table={repeat} links={links} />
    </ReportFrame>
  );
}
