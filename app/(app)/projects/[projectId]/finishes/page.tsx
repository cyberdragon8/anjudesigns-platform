import type { Metadata } from "next";
import Link from "next/link";
import { ProjectFinishes } from "@/components/finishes/project-finishes";
import { SectionHeader } from "@/components/shell/page-header";
import { Panel } from "@/components/ui/panel";
import { listFinishes, listProjectFinishes } from "@/lib/finishes/queries";
import { loadProject } from "@/lib/projects/load";
import { listRooms } from "@/lib/projects/queries";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Finishes" };

export default async function ProjectFinishesPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { ctx, project } = await loadProject(params);
  const [rooms, items, library] = await Promise.all([listRooms(ctx.studio.id, project.id), listProjectFinishes(ctx.studio.id, project.id), listFinishes(ctx.studio.id)]);
  const approved = items.filter((f) => f.status === "approved").length;

  return (
    <>
      <SectionHeader title="Finishes" intro="Paints, tiles, floors and fabrics for each room, chosen from your finish library." route="/projects/[projectId]/finishes">
        <Link href="/finishes" className="inline-flex h-10 items-center rounded-full px-4 font-medium ring-1 ring-inset ring-foreground/15 transition-colors hover:ring-foreground/35 pointer-coarse:h-11">
          Open Library
        </Link>
      </SectionHeader>
      <Panel
        id="finishes"
        className="rise"
        title="Finishes by Room"
        description={items.length ? `${items.length} ${items.length === 1 ? "finish" : "finishes"} chosen, ${approved} approved.` : "Nothing chosen yet. Add a finish to a room from the library."}
      >
        <ProjectFinishes projectId={project.id} rooms={rooms.map((r) => ({ id: r.id, name: r.name }))} items={items} library={library.map((f) => ({ id: f.id, kind: f.kind, name: f.name, brand: f.brand, code: f.code }))} />
      </Panel>
    </>
  );
}
