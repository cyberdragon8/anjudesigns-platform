import type { Metadata } from "next";
import Link from "next/link";
import { SectionHeader } from "@/components/shell/page-header";
import { RoomSchemeList } from "@/components/schemes/room-scheme-list";
import { EmptyState } from "@/components/ui/panel";
import { loadProject } from "@/lib/projects/load";
import { listRooms } from "@/lib/projects/queries";
import { loadRoomJourneys } from "@/lib/projects/room-journey-data";
import { projectSchemeSummaries } from "@/lib/schemes/queries";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Schemes" };

/** Every room's schemes in one place: which room has one chosen, which has some to look at, and which has none yet. */
export default async function SchemesPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { ctx, project } = await loadProject(params);
  const base = `/projects/${project.id}`;
  const [rooms, summaries, journeys] = await Promise.all([listRooms(ctx.studio.id, project.id), projectSchemeSummaries(ctx.studio.id, project.id), loadRoomJourneys(ctx.studio.id, project.id)]);
  // A room with no inspiration yet can still have schemes, but they follow the look better with some.
  const needs = Object.fromEntries(
    rooms.map((r) => {
      const step = journeys.get(r.id)?.steps.find((s) => s.key === "inspiration");
      return [r.id, step && !step.done ? { text: "Needs inspiration", action: "Add Inspiration", href: step.href } : null];
    }),
  );

  return (
    <>
      <SectionHeader title="Schemes" intro="A scheme is one way to furnish a room, made of products your suppliers sell. Get three for a room, then choose one." route="/projects/[projectId]/schemes" />
      {rooms.length ? (
        <>
          <div className="rise">
            <RoomSchemeList base={base} projectId={project.id} rooms={rooms.map((r) => ({ id: r.id, name: r.name, type: r.type, budgetCents: r.budgetCents }))} summaries={summaries} needs={needs} projectBudgetCents={project.budgetCents} />
          </div>
        </>
      ) : (
        <EmptyState
          title="Add the Rooms First"
          action={
            <Link href={`${base}/rooms`} className="inline-flex h-11 items-center rounded-lg bg-foreground px-5 text-sm font-medium text-background hover:opacity-90">
              Add Rooms
            </Link>
          }
        >
          Schemes are made one room at a time.
        </EmptyState>
      )}
    </>
  );
}
