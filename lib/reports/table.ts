import { csvAmount, csvLine } from "@/lib/finance/figures";
import { formatDate } from "@/lib/format";
import { formatMoney } from "@/lib/pricing/money";
import { formatDays, formatHours } from "./figures";

// One table in a report. The page shows it and Download CSV saves exactly the same rows, so the two never disagree.
// Money is whole cents, percentages are basis points, durations are hours or days. Pure, unit tested.

export type ColumnKind = "text" | "money" | "count" | "percent" | "days" | "hours" | "date" | "status";
export type Cell = string | number | null;
export type PillTone = "neutral" | "warn" | "good" | "slate" | "ochre" | "plum" | "sage" | "clay" | "olive";

export type Column = {
  key: string;
  label: string;
  kind: ColumnKind;
  // A status column shows its word in a pill of this tone.
  tones?: Record<string, PillTone>;
  // A short line under the heading in the spreadsheet, for example "Before GST".
  note?: string;
};

// kinds overrides a column's kind for one cell, for a table of different measures such as a summary.
export type Row = { id: string; href?: string; sub?: string; cells: Record<string, Cell>; kinds?: Record<string, ColumnKind> };

export type ReportTable = {
  key: string;
  title: string;
  description?: string;
  columns: Column[];
  rows: Row[];
  totals?: Record<string, Cell>;
  empty: string;
};

export type Sort = { column: string; dir: "asc" | "desc" };

// Reads "table:column" from the page address. Anything unknown leaves the table in its own order.
export function readSort(table: ReportTable, sort: string | undefined, dir: string | undefined): Sort | null {
  if (!sort) return null;
  const [tableKey, column] = sort.split(":");
  if (tableKey !== table.key || !table.columns.some((c) => c.key === column)) return null;
  return { column, dir: dir === "asc" ? "asc" : "desc" };
}

// Sorts rows by a column. Empty cells always sit at the end, and ties keep the first column's order.
export function sortRows(table: ReportTable, sort: Sort | null): Row[] {
  if (!sort) return table.rows;
  const sign = sort.dir === "asc" ? 1 : -1;
  const first = table.columns[0]?.key;
  const label = (r: Row) => String(r.cells[first] ?? "");
  return [...table.rows].sort((a, b) => {
    const x = a.cells[sort.column];
    const y = b.cells[sort.column];
    if (x == null || y == null) return x == null ? (y == null ? label(a).localeCompare(label(b)) : 1) : -1;
    const order = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y));
    return sign * order || label(a).localeCompare(label(b));
  });
}

// One value as plain text for a spreadsheet: dollars and cents for money, a percentage number for percentages.
export function csvValue(kind: ColumnKind, value: Cell): string | number {
  if (value == null) return "";
  if (typeof value === "string") return value;
  switch (kind) {
    case "money":
      return csvAmount(value);
    case "percent":
      return Number((value / 100).toFixed(1));
    case "days":
      return Number(value.toFixed(1));
    case "hours":
      return Number((value / 24).toFixed(1));
    default:
      return value;
  }
}

// The column heading as a spreadsheet shows it, with its unit where that helps.
const csvHeading = (c: Column) => {
  const unit = c.kind === "percent" ? " (%)" : c.kind === "days" || c.kind === "hours" ? " (Days)" : c.kind === "money" ? " (AUD)" : "";
  return `${c.label}${unit}${c.note ? `, ${c.note}` : ""}`;
};

// The table as CSV: the heading row first, then every row, then the totals row when there is one.
export function tableCsv(table: ReportTable, rows: Row[] = table.rows): string {
  const lines = [csvLine(table.columns.map(csvHeading)), ...rows.map((r) => csvLine(table.columns.map((c) => csvValue(r.kinds?.[c.key] ?? c.kind, r.cells[c.key] ?? null))))];
  if (table.totals) lines.push(csvLine(table.columns.map((c, i) => (i === 0 ? "Total" : csvValue(c.kind, table.totals?.[c.key] ?? null)))));
  return `${lines.join("\r\n")}\r\n`;
}

// Whole dollars for headline figures and tables: $12,480. Cents add noise at a glance and stay in the CSV.
export const wholeMoney = (cents: number) => formatMoney(Math.round(cents / 100) * 100);

// One value as the page shows it.
export function displayValue(kind: ColumnKind, value: Cell): string {
  if (value == null) return "";
  if (typeof value === "string") return kind === "date" ? formatDate(value) : value;
  switch (kind) {
    case "money":
      return wholeMoney(value);
    case "percent":
      return `${Number((value / 100).toFixed(1))}%`;
    case "days":
      return formatDays(value);
    case "hours":
      return formatHours(value);
    default:
      return value.toLocaleString("en-AU");
  }
}
