import { and, eq } from "drizzle-orm";
import { ArrowUpRight, Sparkles } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { HelpTip } from "@/components/help-tip";
import { budgetUse } from "@/components/projects/budget-bar";
import { RoomsManager } from "@/components/projects/rooms-manager";
import { SectionHeader } from "@/components/shell/page-header";
import { Panel, Pill, Stat, StatGrid } from "@/components/ui/panel";
import { db } from "@/lib/db";
import { roomSchemes } from "@/lib/db/schema";
import { formatDimensions } from "@/lib/format";
import { summariseBudget } from "@/lib/pricing/budget";
import { formatMoney, moneyInputValue } from "@/lib/pricing/money";
import { loadProject } from "@/lib/projects/load";
import { listRooms } from "@/lib/projects/queries";
import { projectSchedule } from "@/lib/projects/workspace";
import { againstBudget } from "@/lib/selection/figures";
import { mmToMetres } from "@/lib/validation/projects";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Rooms" };

type SchemeState = { chosen: string | null; ready: number; proposing: boolean };

function schemeStatus(st: SchemeState | undefined) {
  if (st?.chosen) return { text: `Chosen: ${st.chosen}`, tone: "sage" as const };
  if (st?.proposing) return { text: "Proposing now", tone: "plum" as const };
  if (st?.ready) return { text: `${st.ready} ready to choose`, tone: "ochre" as const };
  return { text: "Not started", tone: "neutral" as const };
}

export default async function RoomsPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { ctx, project } = await loadProject(params);
  const [rooms, schedule, schemeRows] = await Promise.all([
    listRooms(ctx.studio.id, project.id),
    projectSchedule(ctx.studio.id, project.id),
    db.select({ roomId: roomSchemes.roomId, status: roomSchemes.status, name: roomSchemes.name }).from(roomSchemes).where(and(eq(roomSchemes.studioId, ctx.studio.id), eq(roomSchemes.projectId, project.id))),
  ]);
  const budget = summariseBudget({ budgetCents: project.budgetCents, gstInclusive: project.gstInclusive, targetMarginBps: project.targetMarginBps, roomBudgets: rooms.map((r) => r.budgetCents) });
  const base = `/projects/${project.id}`;

  // Where each room is up to with its schemes: chosen, ready to choose, or still being proposed.
  const schemeState = new Map<string, SchemeState>();
  for (const row of schemeRows) {
    const st = schemeState.get(row.roomId) ?? { chosen: null, ready: 0, proposing: false };
    if (row.status === "chosen") st.chosen = row.name;
    if (row.status === "ready") st.ready++;
    if (row.status === "proposing") st.proposing = true;
    schemeState.set(row.roomId, st);
  }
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
        <Panel
          className="rise mb-6"
          eyebrow="AI Sourcing"
          title="Room Schemes"
          description="Have the AI furnish each room three ways from your suppliers' products, drawn from the inspiration, then choose one."
          action={<Sparkles aria-hidden className="size-5 text-brand" strokeWidth={1.6} />}
          actionClassName="max-lg:hidden"
        >
          <ul aria-label="Room schemes" className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {rooms.map((r) => {
              const status = schemeStatus(schemeState.get(r.id));
              return (
                <li key={r.id}>
                  <Link href={`${base}/rooms/${r.id}/schemes`} className="group flex h-full min-h-14 items-center justify-between gap-3 rounded-xl bg-background/60 px-4 py-3 ring-1 ring-foreground/[0.07] transition-all hover:bg-card hover:shadow-[var(--shadow-soft)] hover:ring-foreground/15">
                    <span className="min-w-0">
                      <span className="block truncate text-[14.5px] font-medium">{r.name}</span>
                      <span className="mt-1 block">
                        <Pill tone={status.tone}>{status.text}</Pill>
                      </span>
                    </span>
                    <ArrowUpRight aria-hidden className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-foreground" />
                  </Link>
                </li>
              );
            })}
          </ul>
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
