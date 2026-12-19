import type { Metadata } from "next";
import { ProjectForm } from "@/components/projects/project-form";
import { SectionHeader } from "@/components/shell/page-header";
import { can } from "@/lib/auth/permissions";
import { moneyInputValue } from "@/lib/pricing/money";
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
      <SectionHeader title="Details" intro="The project name, client, site address, budget, pricing, dates and brief. Everything here can be changed again at any time." route="/projects/[projectId]/edit" />
      <div className="rise">
        <ProjectForm
          projectId={project.id}
          clients={clients.map((c) => ({ id: c.id, name: c.name }))}
          canEditMargin={can({ platformRole: ctx.user.platformRole, role: ctx.role }, "studio.manage_pricing_policy")}
          initial={{
            name: project.name,
            clientId: project.clientId ?? "",
            newClientName: "",
            siteAddress: project.siteAddress ?? "",
            budget: moneyInputValue(project.budgetCents),
            gstInclusive: project.gstInclusive,
            targetMargin: String(project.targetMarginBps / 100),
            sellPolicy: project.sellPolicy === "markup" || project.sellPolicy === "discount" ? project.sellPolicy : "retail",
            sellAdjust: project.sellAdjustBps ? String(project.sellAdjustBps / 100) : "",
            startDate: project.startDate ?? "",
            targetDate: project.targetDate ?? "",
            brief: project.brief ?? "",
            scope: project.scope ?? "",
            constraints: project.constraints ?? "",
          }}
        />
      </div>
    </>
  );
}
