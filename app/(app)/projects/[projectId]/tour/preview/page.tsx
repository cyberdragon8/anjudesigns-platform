import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SectionHeader } from "@/components/shell/page-header";
import { TourViewerLoader } from "@/components/tour/tour-viewer-loader";
import { loadProject } from "@/lib/projects/load";
import { RENDER_CAPTION } from "@/lib/renders/prompt";
import { loadTourView } from "@/lib/tour/queries";
import { photoTourReady } from "@/lib/tour/ready";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Photo Tour Preview" };

export default async function PhotoTourPreviewPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { ctx, project } = await loadProject(params);
  if (!(await photoTourReady())) notFound();
  const view = await loadTourView(ctx.studio.id, project.id, (row) => `/api/tour/${row.id}/image?v=${row.version}`);
  if (!view) notFound();
  return (
    <>
      <SectionHeader back={{ href: `/projects/${project.id}/tour`, label: "Back to Photo Tour" }} title="Photo Tour Preview" intro={project.name} route="/projects/[projectId]/tour" />
      <div className="h-[calc(100dvh-14rem)] min-h-[28rem]">
        <TourViewerLoader view={view} caption={RENDER_CAPTION} height="fill" />
      </div>
    </>
  );
}
