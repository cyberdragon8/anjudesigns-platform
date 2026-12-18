import { can } from "@/lib/auth/permissions";
import { getContext } from "@/lib/auth/session";
import { brisbaneDate, resolvePeriod } from "@/lib/finance/periods";
import { getFinanceSettings } from "@/lib/finance/queries";
import { builders } from "@/lib/reports/build";
import { canSeeReports, getReport } from "@/lib/reports/catalogue";
import { previousPeriod } from "@/lib/reports/periods";
import { projectsReport } from "@/lib/reports/projects";
import { tableCsv } from "@/lib/reports/table";

// Download CSV for every report table: the same rows the page shows, for the period in the address. Only people who
// may open the report get it. Anyone else, clients included, gets a plain not found.
export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ctx = await getContext();
  const actor = ctx ? { platformRole: ctx.user.platformRole, role: ctx.role } : null;
  const definition = getReport(slug);
  const build = definition ? builders[definition.slug] : undefined;
  if (!ctx || !actor || !canSeeReports(actor) || !definition || !build || !can(actor, definition.permission)) return new Response("Not found", { status: 404 });

  const url = new URL(request.url);
  const search = Object.fromEntries(url.searchParams.entries());
  const settings = await getFinanceSettings(ctx.studio.id);
  const now = new Date();
  const today = brisbaneDate(now);
  const period = resolvePeriod(search, today, settings.financialYearStartMonth);
  const input = { studioId: ctx.studio.id, period, comparison: previousPeriod(period, today), now, today };
  const report = definition.slug === "projects" ? await projectsReport(input, { stage: search.stage }) : await build(input);
  const table = report.tables.find((t) => t.key === search.table) ?? report.tables[0];
  if (!table) return new Response("Not found", { status: 404 });

  const filename = `${definition.slug}-${table.key}-${period.from}-to-${period.to}.csv`;
  return new Response(tableCsv(table), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${filename}"`, "Cache-Control": "private, no-store" },
  });
}
