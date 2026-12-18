import "server-only";
import { redirect } from "next/navigation";
import { can } from "@/lib/auth/permissions";
import { requireContext } from "@/lib/auth/session";
import { brisbaneDate, resolvePeriod } from "@/lib/finance/periods";
import { getFinanceSettings } from "@/lib/finance/queries";
import { canSeeReports, getReport, type ReportSlug } from "./catalogue";
import { previousPeriod } from "./periods";
import type { ReportInput } from "./types";

export type ReportSearch = { period?: string; from?: string; to?: string; compare?: string; sort?: string; dir?: string; stage?: string };

// Opens a report for the signed-in person: checks they may see it, then works out the period from the page address
// (this financial year when none is chosen) and the period to compare it with. Clients and people without the
// report's permission are sent back.
export async function openReport(slug: ReportSlug | null, params: ReportSearch) {
  const ctx = await requireContext();
  const actor = { platformRole: ctx.user.platformRole, role: ctx.role };
  if (!canSeeReports(actor)) redirect("/dashboard");
  const definition = slug ? getReport(slug) : null;
  if (slug && (!definition || !can(actor, definition.permission))) redirect("/reports");
  const settings = await getFinanceSettings(ctx.studio.id);
  const now = new Date();
  const today = brisbaneDate(now);
  const period = resolvePeriod(params, today, settings.financialYearStartMonth);
  const comparison = previousPeriod(period, today);
  const input: ReportInput = { studioId: ctx.studio.id, period, comparison, today, now };
  return { ctx, actor, definition, input, compare: params.compare !== "off", settings };
}
