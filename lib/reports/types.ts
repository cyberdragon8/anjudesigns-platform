import type { Period } from "@/lib/finance/periods";
import type { Delta } from "./figures";
import type { Comparison } from "./periods";
import type { ReportTable } from "./table";

// What every report is given, and the shapes it hands back to its page, the hub and Download CSV.

export type ReportInput = { studioId: string; period: Period; comparison: Comparison; today: string; now: Date };

export type DeltaKind = "percent" | "points" | "count";

// One headline figure: its value as shown, how it moved against the comparison, and whether up is good news.
export type Figure = {
  label: string;
  value: string;
  sub?: string;
  delta?: Delta | null;
  deltaKind?: DeltaKind;
  // Up is good for revenue, bad for days waiting. Undefined means neither, so the change is shown without a tone.
  upIsGood?: boolean;
  previous?: string;
};

// The hub card's figure and its small trend line: one number for each of the last twelve months.
export type Headline = Figure & { trend: (number | null)[] | null; trendLabels: string[]; trendKind?: "money" | "count"; note?: string };

export type ReportResult = { headline: Headline; figures: Figure[]; tables: ReportTable[] };
