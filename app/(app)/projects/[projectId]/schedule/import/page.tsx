import type { Metadata } from "next";
import { ImportWizard } from "@/components/selection/import-wizard";
import { SectionHeader } from "@/components/shell/page-header";
import { loadProject } from "@/lib/projects/load";
import { projectSchedule } from "@/lib/projects/workspace";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Import a Schedule" };

export default async function ImportSchedulePage({ params }: { params: Promise<{ projectId: string }> }) {
  const { ctx, project } = await loadProject(params);
  const schedule = await projectSchedule(ctx.studio.id, project.id);
  return (
    <>
      <SectionHeader title="Import a Schedule" intro="Bring in a schedule from Excel or CSV. Nothing is added until you have checked it." route="/projects/[projectId]/schedule/import" back={{ href: `/projects/${project.id}/schedule`, label: "Selections" }} />
      <ImportWizard projectId={project.id} rooms={schedule.rooms.map((r) => ({ id: r.id, name: r.name }))} codes={schedule.rooms.flatMap((r) => r.slots.map((s) => s.docCode))} />
    </>
  );
}
