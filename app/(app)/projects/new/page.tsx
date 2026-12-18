import type { Metadata } from "next";
import { ImportPanel } from "@/components/projects/import-panel";
import { ProjectForm } from "@/components/projects/project-form";
import { PageHeader } from "@/components/shell/page-header";
import { Panel } from "@/components/ui/panel";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { listClients } from "@/lib/projects/queries";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "New Project" };

export default async function NewProjectPage({ searchParams }: PageProps<"/projects/new">) {
  const [ctx, query] = await Promise.all([requirePermission("projects.manage"), searchParams]);
  const clients = await listClients(ctx.studio.id);
  // Starting from a client's page picks that client.
  const preset = typeof query.client === "string" && clients.some((c) => c.id === query.client) ? query.client : "";

  return (
    <>
      <PageHeader title="New Project" intro="Start from a document your client sent, or enter the details yourself." route="/projects/new" />
      <Panel className="rise max-w-3xl" title="Start From a Document" description="Upload or paste a proposal, specification or brief. The details are drafted for you to check before anything is saved.">
        <ImportPanel projectId={null} />
      </Panel>
      <section className="rise mt-16" style={{ animationDelay: "80ms" }}>
        <h2 className="mb-6 text-[2rem]">Or Enter the Details Yourself</h2>
        <ProjectForm
          projectId={null}
          clients={clients.map((c) => ({ id: c.id, name: c.name }))}
          canEditMargin={can({ platformRole: ctx.user.platformRole, role: ctx.role }, "studio.manage_pricing_policy")}
          initial={{ name: "", clientId: preset, newClientName: "", siteAddress: "", budget: "", gstInclusive: true, targetMargin: "25", sellPolicy: "retail", sellAdjust: "", startDate: "", targetDate: "", brief: "", scope: "", constraints: "" }}
        />
      </section>
    </>
  );
}
