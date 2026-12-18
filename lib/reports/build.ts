import "server-only";
import type { ReportSlug } from "./catalogue";
import { aiReport } from "./ai";
import { decisionsReport } from "./decisions";
import { studioPerformance } from "./performance";
import { productsReport } from "./products";
import { projectsReport } from "./projects";
import { suppliersReport } from "./suppliers";
import { teamReport } from "./team";
import type { ReportInput, ReportResult } from "./types";

// Each built report, by its address. The hub reads their headlines and Download CSV reads their tables.
// Leads and Proposals has no builder yet, so it has no page, card or CSV.
export const builders: Partial<Record<ReportSlug, (input: ReportInput) => Promise<ReportResult>>> = {
  "studio-performance": studioPerformance,
  projects: (input) => projectsReport(input),
  "suppliers-and-spend": suppliersReport,
  "products-and-categories": productsReport,
  "client-decisions": decisionsReport,
  "team-workload": teamReport,
  "ai-usage": aiReport,
};
