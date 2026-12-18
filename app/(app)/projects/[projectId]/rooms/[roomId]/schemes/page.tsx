import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { SchemeCard } from "@/components/schemes/scheme-card";
import { ProposeSchemes, SchemeWatcher } from "@/components/schemes/scheme-forms";
import { PageHeader } from "@/components/shell/page-header";
import { loadProject } from "@/lib/projects/load";
import { getRoom } from "@/lib/projects/queries";
import { listRoomSchemes } from "@/lib/schemes/queries";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Room Schemes" };

export default async function RoomSchemesPage({ params }: { params: Promise<{ projectId: string; roomId: string }> }) {
  const { ctx, project } = await loadProject(params);
  const { roomId } = await params;
  const room = z.uuid().safeParse(roomId).success ? await getRoom(ctx.studio.id, project.id, roomId) : null;
  if (!room) notFound();
  const { latest, chosen } = await listRoomSchemes(ctx.studio.id, project.id, room.id);
  const working = latest.some((s) => s.status === "proposing" || s.render?.status === "generating");

  return (
    <>
      {working ? <SchemeWatcher /> : null}
      <Link href={`/projects/${project.id}`} className="text-sm underline underline-offset-4">
        {project.name}
      </Link>
      <div className="mt-6">
        <PageHeader
          title={`${room.name} Schemes`}
          intro="Three complete ways to furnish this room, drawn from the project's inspiration and made only of products your suppliers have for sale. Choose one, then fine tune it."
          route="/projects/[projectId]/rooms/[roomId]/schemes"
        />
      </div>

      {chosen ? (
        <p className="mb-8">
          The chosen scheme is{" "}
          <Link href={`/projects/${project.id}/schemes/${chosen.id}`} className="underline underline-offset-4">
            {chosen.name}
          </Link>
          . Its products are on the{" "}
          <Link href={`/projects/${project.id}/schedule`} className="underline underline-offset-4">
            Selections page
          </Link>
          .
        </p>
      ) : null}

      {latest.length ? (
        <section aria-label="Proposed schemes" className="grid gap-6 lg:grid-cols-3">
          {latest.map((scheme) => (
            <SchemeCard key={scheme.id} scheme={scheme} budgetCents={room.budgetCents} gstInclusive={project.gstInclusive} />
          ))}
        </section>
      ) : (
        <div className="max-w-2xl border border-border bg-card p-6">
          <h2 className="text-2xl">No Schemes Yet</h2>
          <p className="mt-2 text-muted-foreground">
            The AI reads the project&apos;s inspiration, brief and budget, then furnishes this room three different ways from your suppliers&apos; catalogues. Add{" "}
            <Link href={`/projects/${project.id}/inspiration`} className="text-foreground underline underline-offset-4">
              inspiration
            </Link>{" "}
            first for the best results{room.lengthMm && room.widthMm ? "" : ", and the room's size so pieces are checked to fit"}.
          </p>
        </div>
      )}

      <section className="mt-14 border-t border-border pt-10">
        <h2 className="mb-6 text-2xl">{latest.length ? "Propose Again" : "Propose Schemes"}</h2>
        <ProposeSchemes projectId={project.id} roomId={room.id} again={latest.length > 0} />
      </section>
    </>
  );
}
