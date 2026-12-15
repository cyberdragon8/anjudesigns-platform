import type { Metadata } from "next";
import { ImportPanel } from "@/components/projects/import-panel";
import { ProjectForm } from "@/components/projects/project-form";
import { PageHeader } from "@/components/shell/page-header";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { listClients } from "@/lib/projects/queries";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "New Project" };

export default async function NewProjectPage() {
  const ctx = await requirePermission("projects.manage");
  const clients = await listClients(ctx.studio.id);

  return (
    <>
      <PageHeader title="New Project" intro="Start from a document your client sent, or enter the details yourself." route="/projects/new" />
      <section className="rise">
        <h2 className="text-3xl">Start From a Document</h2>
        <p className="mb-6 mt-2 max-w-2xl text-muted-foreground">Upload or paste a proposal, specification or brief. The details are drafted for you to check before anything is saved.</p>
        <ImportPanel projectId={null} />
      </section>
      <section className="rise mt-16 border-t border-border pt-12" style={{ animationDelay: "80ms" }}>
        <h2 className="mb-8 text-3xl">Or Enter the Details Yourself</h2>
        <ProjectForm
          projectId={null}
          clients={clients.map((c) => ({ id: c.id, name: c.name }))}
          canEditMargin={can({ platformRole: ctx.user.platformRole, role: ctx.role }, "studio.manage_pricing_policy")}
          initial={{ name: "", clientId: "", newClientName: "", siteAddress: "", budget: "", gstInclusive: true, targetMargin: "25", sellPolicy: "retail", sellAdjust: "", startDate: "", targetDate: "", brief: "", scope: "", constraints: "" }}
        />
      </section>
    </>
  );
}
