import type { Metadata } from "next";
import Link from "next/link";
import { RoomJourneyStrip } from "@/components/projects/room-journey";
import { SectionHeader } from "@/components/shell/page-header";
import { RoomSchemeList } from "@/components/schemes/room-scheme-list";
import { EmptyState, Panel } from "@/components/ui/panel";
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
  // The first room still waiting on a scheme, for the one next step at the top of the page.
  const waiting = rooms.map((r) => journeys.get(r.id)).find((j) => j?.next && (j.next.key === "schemes" || j.next.key === "choose"));

  return (
    <>
      <SectionHeader title="Schemes" intro="A scheme is one way to furnish a room, made of products your suppliers sell. Get three for a room, then choose one." route="/projects/[projectId]/schemes" />
      {rooms.length ? (
        <>
          {waiting ? (
            <section aria-label="Next room" className="rise mb-6 rounded-2xl bg-card p-5 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06]">
              <RoomJourneyStrip journey={waiting} />
            </section>
          ) : null}
          <Panel className="rise" flush title="Rooms" description="Open a room to see its schemes, compare them and choose one.">
            <RoomSchemeList base={base} rooms={rooms.map((r) => ({ id: r.id, name: r.name, budgetCents: r.budgetCents }))} summaries={summaries} projectBudgetCents={project.budgetCents} />
          </Panel>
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
