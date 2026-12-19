import { Download } from "lucide-react";
import Link from "next/link";
import { Panel, Pill } from "@/components/ui/panel";
import { displayValue, sortRows, type Column, type ReportTable, type Sort } from "@/lib/reports/table";
import { cn } from "@/lib/utils";

const numeric = new Set(["money", "count", "percent", "days", "hours"]);

/**
 * A report table in a panel: a heading, what it shows, Download CSV, and a header link on every column to sort by
 * it. The sort is kept in the page address. Numbers line up on the right in even widths so columns compare.
 */
export function ReportTableView({ table, sort, sortHref, csvHref, footnote, className }: { table: ReportTable; sort: Sort | null; sortHref: (column: string, dir: "asc" | "desc") => string; csvHref: string; footnote?: string; className?: string }) {
  const rows = sortRows(table, sort);
  const firstKey = table.columns[0]?.key;
  const nextDir = (c: Column): "asc" | "desc" => (sort?.column === c.key ? (sort.dir === "asc" ? "desc" : "asc") : c.kind === "text" || c.kind === "date" ? "asc" : "desc");

  return (
    <section aria-label={table.title} id={table.key} className={cn("rise min-w-0 scroll-mt-6 break-inside-avoid-page", className)}>
      <Panel
        as="div"
        title={table.title}
        description={table.description}
        action={
          <a href={csvHref} download className="inline-flex h-10 items-center gap-2 rounded-md px-4 font-medium ring-1 ring-inset ring-foreground/15 transition-colors hover:ring-foreground/35 pointer-coarse:h-11 print:hidden">
            <Download aria-hidden className="size-4" strokeWidth={1.7} />
            Download CSV
          </a>
        }
        flush
      >
        {rows.length ? (
          <div className="overflow-x-auto print:overflow-visible">
            <table className={cn("text-[15px]", table.columns.length > 6 ? "min-w-[60rem]" : table.columns.length > 4 ? "min-w-[40rem]" : "min-w-[28rem]", "print:min-w-0")}>
              <caption className="sr-only">{`${table.title}. Choose a column heading to sort by it.`}</caption>
              <thead>
                <tr>
                  {table.columns.map((c) => {
                    const active = sort?.column === c.key;
                    return (
                      <th key={c.key} scope="col" aria-sort={active ? (sort?.dir === "asc" ? "ascending" : "descending") : undefined} className={cn(numeric.has(c.kind) && "text-right")}>
                        <Link href={sortHref(c.key, nextDir(c))} scroll={false} className={cn("inline-flex items-center gap-1 underline-offset-4 hover:underline pointer-coarse:py-2 print:no-underline", active && "text-foreground")}>
                          {c.label}
                          {active ? <span aria-hidden>{sort?.dir === "asc" ? "↑" : "↓"}</span> : null}
                          <span className="sr-only">{active ? `, sorted ${sort?.dir === "asc" ? "lowest first" : "highest first"}. Sort the other way.` : `, sort by ${c.label.toLowerCase()}`}</span>
                        </Link>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    {table.columns.map((c) => {
                      const kind = row.kinds?.[c.key] ?? c.kind;
                      const value = row.cells[c.key] ?? null;
                      if (c.key === firstKey) {
                        return (
                          <th key={c.key} scope="row" className="min-w-[14rem] py-3.5 pr-4 text-left font-normal">
                            {row.href ? (
                              <Link href={row.href} className="font-medium underline-offset-4 hover:underline">
                                {displayValue(kind, value)}
                              </Link>
                            ) : (
                              <span className="font-medium">{displayValue(kind, value)}</span>
                            )}
                            {row.sub ? <span className="block text-sm text-muted-foreground">{row.sub}</span> : null}
                          </th>
                        );
                      }
                      return (
                        <td key={c.key} className={cn(numeric.has(kind) && "text-right tabular-nums whitespace-nowrap", c.kind === "date" && "whitespace-nowrap", value == null && "text-muted-foreground")}>
                          {kind === "status" && typeof value === "string" ? <Pill tone={c.tones?.[value] ?? "neutral"}>{value}</Pill> : value == null ? <span role="img" aria-label="None" className="inline-block h-px w-3 bg-current align-middle opacity-60" /> : displayValue(kind, value)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
              {table.totals ? (
                <tfoot>
                  <tr className="border-t border-border font-medium [&>*]:px-4 [&>*]:py-3.5 [&>*:first-child]:pl-6 sm:[&>*:first-child]:pl-8 [&>*:last-child]:pr-6 sm:[&>*:last-child]:pr-8">
                    {table.columns.map((c, i) =>
                      i === 0 ? (
                        <th key={c.key} scope="row" className="text-left">
                          Total
                        </th>
                      ) : (
                        <td key={c.key} className={cn(numeric.has(c.kind) && "text-right tabular-nums whitespace-nowrap")}>
                          {table.totals?.[c.key] != null ? displayValue(c.kind, table.totals[c.key] ?? null) : ""}
                        </td>
                      ),
                    )}
                  </tr>
                </tfoot>
              ) : null}
            </table>
          </div>
        ) : (
          <p className="px-6 py-6 text-muted-foreground sm:px-8">{table.empty}</p>
        )}
        {footnote ? <p className="border-t border-border/70 px-6 py-4 text-sm leading-relaxed text-muted-foreground sm:px-8">{footnote}</p> : null}
      </Panel>
    </section>
  );
}
