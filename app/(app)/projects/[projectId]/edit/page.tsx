import type { Metadata } from "next";
import { ProjectForm } from "@/components/projects/project-form";
import { SectionHeader } from "@/components/shell/page-header";
import { can } from "@/lib/auth/permissions";
import { projectFormValues } from "@/lib/projects/form-values";
import { loadProject } from "@/lib/projects/load";
import { listClients } from "@/lib/projects/queries";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Project Details" };

export default async function EditProjectPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { ctx, project } = await loadProject(params);
  const clients = await listClients(ctx.studio.id);
  return (
    <>
      <SectionHeader title="Details" intro="Everything here can be changed again at any time." route="/projects/[projectId]/edit" />
      <div className="rise">
        <ProjectForm
          projectId={project.id}
          clients={clients.map((c) => ({ id: c.id, name: c.name }))}
          canEditMargin={can({ platformRole: ctx.user.platformRole, role: ctx.role }, "studio.manage_pricing_policy")}
          initial={projectFormValues(project)}
        />
      </div>
    </>
  );
}
