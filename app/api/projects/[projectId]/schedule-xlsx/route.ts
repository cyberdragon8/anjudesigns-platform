import { z } from "zod";
import { can } from "@/lib/auth/permissions";
import { getContext } from "@/lib/auth/session";
import { fileSlug } from "@/lib/documents/pdf-kit";
import { getProject } from "@/lib/projects/queries";
import { buildScheduleView } from "@/lib/selection/build-view";
import { buildWorkbook } from "@/lib/selection/export";
import { writeWorkbook } from "@/lib/selection/export-xlsx";
import { todayInBrisbane } from "@/lib/selection/lead-time";
import { loadSchedule } from "@/lib/selection/queries";
import { isScheduleType } from "@/lib/selection/schedule-types";
import { loadFields } from "@/lib/selection/server";
import { latestDecisions, orderedSlots } from "@/lib/variations/queries";

const notFound = () => new Response("Not found", { status: 404 });

// The schedule as an Excel file: a summary sheet and one sheet for each room.
// ?type=ffe|finishes|lighting|joinery for one schedule, &costs=0 to leave trade cost and margin out.
// For the studio team only. Trade cost and margin are included only for people allowed to see costs.
export async function GET(request: Request, { params }: { params: Promise<{ projectId: string }> }) {
  const ctx = await getContext();
  if (!ctx) return notFound();
  const { projectId } = await params;
  if (!z.uuid().safeParse(projectId).success) return notFound();
  const actor = { platformRole: ctx.user.platformRole, role: ctx.role };
  if ((ctx.role === "client" && actor.platformRole !== "super_admin") || !can(actor, "projects.manage")) return notFound();
  const query = new URL(request.url).searchParams;
  const type = query.get("type");
  if (type && !isScheduleType(type)) return notFound();
  const canSeeCosts = can(actor, "projects.view_costs");
  const costs = canSeeCosts && query.get("costs") !== "0";

  const found = await getProject(ctx.studio.id, projectId);
  if (!found) return notFound();
  const [schedule, decisions, ordered, fields] = await Promise.all([loadSchedule(ctx.studio.id, projectId), latestDecisions(ctx.studio.id, projectId), orderedSlots(ctx.studio.id, projectId), loadFields(ctx.studio.id)]);
  const view = buildScheduleView({ project: found.project, rooms: schedule.rooms, canSeeCosts: costs, today: todayInBrisbane(), decisions, ordered, fitFor: () => null });
  const sheets = buildWorkbook(view, { costs, fields, scheduleType: type && isScheduleType(type) ? type : "all" });
  const file = await writeWorkbook(sheets, { projectName: found.project.name, studioName: ctx.studio.name });
  const filename = [fileSlug(found.project.name, "Project"), "Schedule", costs ? "Studio" : null].filter(Boolean).join("-");
  return new Response(new Uint8Array(file), {
    headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="${filename}.xlsx"`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
  });
}
