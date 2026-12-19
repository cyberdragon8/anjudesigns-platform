import type { ReportSearch } from "@/lib/reports/context";
import type { ReportInput } from "@/lib/reports/types";

/** What each report's tab is given by the Reports page: the address, the period and whether to compare. */
export type ReportViewProps = { params: ReportSearch; input: ReportInput; compare: boolean };
