import { and, eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { SectionHeader } from "@/components/shell/page-header";
import { emptyLine, quiet, textAction } from "@/components/projects/workspace/ui";
import { Panel, PanelList, PanelRow } from "@/components/ui/panel";
import { db } from "@/lib/db";
import { roomSchemes } from "@/lib/db/schema";
import { loadProject } from "@/lib/projects/load";
import { listRooms } from "@/lib/projects/queries";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Schemes" };

/** Every room's schemes in one list: which room has one chosen, which has some to look at, and which has none yet. */
export default async function SchemesPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { ctx, project } = await loadProject(params);
  const [rooms, schemes] = await Promise.all([
    listRooms(ctx.studio.id, project.id),
    db
      .select({ roomId: roomSchemes.roomId, name: roomSchemes.name, status: roomSchemes.status })
      .from(roomSchemes)
      .where(and(eq(roomSchemes.studioId, ctx.studio.id), eq(roomSchemes.projectId, project.id))),
  ]);
  const base = `/projects/${project.id}`;

  const line = (roomId: string) => {
    const mine = schemes.filter((s) => s.roomId === roomId);
    const chosen = mine.find((s) => s.status === "chosen");
    if (chosen) return { text: `Chosen: ${chosen.name}`, action: "Open" };
    const ready = mine.filter((s) => s.status === "ready").length;
    if (ready) return { text: `${ready === 1 ? "1 scheme" : `${ready} schemes`} to choose from`, action: "Choose a Scheme" };
    if (mine.some((s) => s.status === "proposing")) return { text: "Schemes are being put together", action: "Open" };
    return { text: "No schemes yet", action: "Propose Schemes" };
  };

  return (
    <>
      <SectionHeader title="Schemes" intro="A scheme is one complete way to furnish a room, made of products your suppliers have for sale. Propose three, then choose one for each room." route="/projects/[projectId]/schemes" />
      {rooms.length ? (
        <Panel className="rise" title="Rooms" flush>
          <PanelList label="Schemes by room">
            {rooms.map((room) => {
              const state = line(room.id);
              return (
                <PanelRow key={room.id}>
                  <span className="min-w-0">
                    <span className="block font-medium">{room.name}</span>
                    <span className={quiet}>{state.text}</span>
                  </span>
                  <Link href={`${base}/rooms/${room.id}/schemes`} className={textAction}>
                    {state.action}
                    <span className="sr-only"> for the {room.name}</span>
                  </Link>
                </PanelRow>
              );
            })}
          </PanelList>
        </Panel>
      ) : (
        <p className={emptyLine}>
          Add the rooms first, then propose schemes for each one.{" "}
          <Link href={`${base}/rooms`} className={textAction}>
            Add Rooms
          </Link>
        </p>
      )}
    </>
  );
}
