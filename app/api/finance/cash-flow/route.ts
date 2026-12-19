import { can } from "@/lib/auth/permissions";
import { getContext } from "@/lib/auth/session";
import { forecastCsv } from "@/lib/finance/cashflow";
import { studioForecast } from "@/lib/finance/cashflow-queries";

// The cash flow forecast as a spreadsheet, with the same view and filters as the page. Studio finance never
// reaches clients.
export async function GET(request: Request) {
  const ctx = await getContext();
  if (!ctx || !can({ platformRole: ctx.user.platformRole, role: ctx.role }, "projects.view_costs")) return new Response("Not found", { status: 404 });
  const url = new URL(request.url);
  const project = url.searchParams.get("project");
  const { forecast, today } = await studioForecast(ctx.studio.id, {
    view: url.searchParams.get("view") === "months" ? "months" : "weeks",
    projectId: project && /^[0-9a-f-]{36}$/.test(project) ? project : null,
    countUnsure: url.searchParams.get("unsure") === "1",
  });
  return new Response(`${forecastCsv(forecast, ctx.studio.name).join("\r\n")}\r\n`, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="cash-flow-${forecast.view}-from-${today}.csv"`, "Cache-Control": "private, no-store" },
  });
}
