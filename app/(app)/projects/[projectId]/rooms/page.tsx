import type { Metadata } from "next";
import { HelpTip } from "@/components/help-tip";
import { budgetUse } from "@/components/projects/budget-bar";
import { RoomJourneyStrip } from "@/components/projects/room-journey";
import { RoomsManager } from "@/components/projects/rooms-manager";
import { SectionHeader } from "@/components/shell/page-header";
import { Panel, Stat, StatGrid } from "@/components/ui/panel";
import { formatDimensions } from "@/lib/format";
import { summariseBudget } from "@/lib/pricing/budget";
import { formatMoney, moneyInputValue } from "@/lib/pricing/money";
import { loadProject } from "@/lib/projects/load";
import { listRooms } from "@/lib/projects/queries";
import { loadRoomJourneys } from "@/lib/projects/room-journey-data";
import { projectSchedule } from "@/lib/projects/workspace";
import { againstBudget } from "@/lib/selection/figures";
import { mmToMetres } from "@/lib/validation/projects";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Rooms" };

export default async function RoomsPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { ctx, project } = await loadProject(params);
  const [rooms, schedule, journeys] = await Promise.all([listRooms(ctx.studio.id, project.id), projectSchedule(ctx.studio.id, project.id), loadRoomJourneys(ctx.studio.id, project.id)]);
  const budget = summariseBudget({ budgetCents: project.budgetCents, gstInclusive: project.gstInclusive, targetMarginBps: project.targetMarginBps, roomBudgets: rooms.map((r) => r.budgetCents) });

  // Selected spend per room, on the same GST basis as the room budgets.
  const spendByRoom = new Map(schedule.rooms.map((r) => [r.id, againstBudget(r.totals.sellCents, project.gstInclusive)]));

  return (
    <>
      <SectionHeader
        title="Rooms"
        intro="Each room, its size and its budget. Click a value to change it."
        route="/projects/[projectId]/rooms"
      />

      <Panel id="rooms" data-guide="rooms.list" className="rise mb-6" flush bodyClassName="border-t-0">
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
              budgetCents: r.budgetCents,
              selectedCents: spendByRoom.get(r.id) ?? 0,
            }))}
          />
      </Panel>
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
        <Panel className="rise" flush title="Room Progress" description="Four steps for each room. Choose any step to open it for that room.">
          <ul aria-label="Room progress" className="divide-y divide-border/70">
            {rooms.map((r) => {
              const journey = journeys.get(r.id);
              return journey ? (
                <li key={r.id} className="px-6 py-3.5 sm:px-8">
                  <RoomJourneyStrip journey={journey} />
                </li>
              ) : null;
            })}
          </ul>
        </Panel>
      ) : null}
    </>
  );
}
