import type { Metadata } from "next";
import { HelpTip } from "@/components/help-tip";
import { budgetUse } from "@/components/projects/budget-bar";
import { RoomsManager } from "@/components/projects/rooms-manager";
import { SectionHeader } from "@/components/shell/page-header";
import { RoomSchemeList } from "@/components/schemes/room-scheme-list";
import { Panel, Stat, StatGrid } from "@/components/ui/panel";
import { formatDimensions } from "@/lib/format";
import { summariseBudget } from "@/lib/pricing/budget";
import { formatMoney, moneyInputValue } from "@/lib/pricing/money";
import { loadProject } from "@/lib/projects/load";
import { listRooms } from "@/lib/projects/queries";
import { projectSchedule } from "@/lib/projects/workspace";
import { projectSchemeSummaries } from "@/lib/schemes/queries";
import { againstBudget } from "@/lib/selection/figures";
import { mmToMetres } from "@/lib/validation/projects";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Rooms" };

export default async function RoomsPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { ctx, project } = await loadProject(params);
  const [rooms, schedule, schemeSummaries] = await Promise.all([
    listRooms(ctx.studio.id, project.id),
    projectSchedule(ctx.studio.id, project.id),
    projectSchemeSummaries(ctx.studio.id, project.id),
  ]);
  const budget = summariseBudget({ budgetCents: project.budgetCents, gstInclusive: project.gstInclusive, targetMarginBps: project.targetMarginBps, roomBudgets: rooms.map((r) => r.budgetCents) });
  const base = `/projects/${project.id}`;

  // Selected spend per room, on the same GST basis as the room budgets.
  const spendByRoom = new Map(schedule.rooms.map((r) => [r.id, againstBudget(r.totals.sellCents, project.gstInclusive)]));

  return (
    <>
      <SectionHeader
        title="Rooms"
        intro="Every room or space in the project, with its budget and size. Open a room's schemes to have it furnished three ways from your suppliers' products, then choose one."
        route="/projects/[projectId]/rooms"
      />

      {budget.hasBudget ? (
        <section aria-label="Room budgets" className="rise mb-6">
          <StatGrid className="lg:grid-cols-3">
            <Stat label={project.gstInclusive ? "Project Budget Including GST" : "Project Budget Before GST"} value={formatMoney(project.budgetCents ?? 0)} help={<HelpTip tip="project.budget" />} />
            <Stat label="Allocated to Rooms" value={formatMoney(budget.allocated)} help={<HelpTip tip="room.budget" />} />
            <Stat label={budget.overAllocated ? "Over Allocated By" : "Left to Allocate"} value={formatMoney(Math.abs(budget.unallocated))} tone={budget.overAllocated ? "warn" : undefined} />
          </StatGrid>
          {budget.overAllocated ? (
            <p role="alert" className="mt-3 text-sm font-medium text-destructive">
              Room budgets add up to more than the project budget. Reduce a room or raise the budget.
            </p>
          ) : null}
        </section>
      ) : null}

      {rooms.length ? (
        <Panel className="rise mb-6" flush title="Room Schemes" description="Furnish each room three ways from your suppliers' products, drawn from the inspiration, then choose one.">
          <RoomSchemeList base={base} rooms={rooms.map((r) => ({ id: r.id, name: r.name, budgetCents: r.budgetCents }))} summaries={schemeSummaries} projectBudgetCents={project.budgetCents} />
        </Panel>
      ) : null}

      <Panel id="rooms" className="rise" title="Rooms" description={rooms.length ? `${rooms.length} ${rooms.length === 1 ? "room" : "rooms"} in this project.` : undefined} flush={rooms.length > 0}>
        <div className={rooms.length ? "px-6 pb-6 sm:px-8" : ""}>
          <RoomsManager
            projectId={project.id}
            rooms={rooms.map((r) => ({
              id: r.id,
              name: r.name,
              type: r.type,
              dimensions: formatDimensions(r.lengthMm, r.widthMm, r.heightMm),
              budget: r.budgetCents == null ? "No budget" : formatMoney(r.budgetCents),
              notes: r.notes,
              values: { name: r.name, type: r.type ?? "", length: mmToMetres(r.lengthMm), width: mmToMetres(r.widthMm), height: mmToMetres(r.heightMm), budget: moneyInputValue(r.budgetCents), notes: r.notes ?? "" },
              spend: r.budgetCents != null || spendByRoom.get(r.id) ? budgetUse(spendByRoom.get(r.id) ?? 0, r.budgetCents) : null,
            }))}
          />
        </div>
      </Panel>
    </>
  );
}
