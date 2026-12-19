import { periodQuery } from "@/lib/reports/periods";
import { readSort, type ReportTable } from "@/lib/reports/table";
import type { Figure, ReportInput } from "@/lib/reports/types";
import { ReportTableView } from "./report-table";

type Links = { slug: string; input: ReportInput; compare: boolean; keep?: Record<string, string | undefined>; sort?: string; dir?: string };

/** One report table with its sort links and its Download CSV link, both keeping the period and any filter. */
export function ReportTableBlock({ table, links, footnote, className }: { table: ReportTable; links: Links; footnote?: string; className?: string }) {
  const { slug, input, compare, keep = {} } = links;
  // Each report is a tab of the Reports page, so sorting keeps the tab, the period and any filter.
  const sortHref = (column: string, dir: "asc" | "desc") => `/reports?${periodQuery(input.period, { ...keep, compare: compare ? undefined : "off", sort: `${table.key}:${column}`, dir, tab: slug })}#${table.key}`;
  const csvHref = `/api/reports/${slug}?${periodQuery(input.period, { ...keep, table: table.key })}`;
  // Without the comparison, the columns that only hold the previous period are left out.
  const shown = compare ? table : { ...table, columns: table.columns.filter((c) => !c.key.startsWith("previous") && c.key !== "change") };
  return <ReportTableView table={shown} sort={readSort(shown, links.sort, links.dir)} sortHref={sortHref} csvHref={csvHref} footnote={footnote} className={className} />;
}

// Without the comparison, figures show only their own value.
export const withoutComparison = (figures: Figure[]): Figure[] => figures.map((f) => ({ ...f, delta: null, previous: undefined }));
