import { resolveTab, tabHref } from "@/lib/section/tabs";
import type { ReportSlug } from "./catalogue";
import type { Period } from "@/lib/finance/periods";
import { periodQuery } from "./periods";

// The tabs of the Reports page: an overview, then one tab per report. Each report used to be a page of its own at
// /reports/<slug>. Those addresses now lead to the report's tab, keeping the period and anything else given.

export type ReportTab = "overview" | Exclude<ReportSlug, "leads-and-proposals">;
export const reportTabs: readonly ReportTab[] = ["overview", "studio-performance", "projects", "suppliers-and-spend", "products-and-categories", "client-decisions", "team-workload", "ai-usage"];

/** The tab an address asks for. Anything unknown is the overview. */
export const resolveReportTab = (value?: string | null): ReportTab => resolveTab(value, reportTabs);

/** The address of a report's tab for a period, with anything else to keep, such as a stage filter or a sort. */
export function reportHref(tab: ReportTab, period: Period, extra: Record<string, string | undefined> = {}): string {
  const query = new URLSearchParams(periodQuery(period));
  return tabHref("/reports", tab, reportTabs, { ...Object.fromEntries(query), ...extra });
}

/** Where an old report address goes: /reports/projects?period=month becomes /reports?period=month&tab=projects. */
export function legacyReportHref(slug: string, search: Record<string, string | string[] | undefined>): string {
  const tab = resolveReportTab(slug);
  const keep: Record<string, string> = {};
  for (const [name, value] of Object.entries(search)) {
    const one = Array.isArray(value) ? value[0] : value;
    if (one) keep[name] = one;
  }
  return tabHref("/reports", tab, reportTabs, keep);
}
