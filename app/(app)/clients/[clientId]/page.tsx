import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ClientForm } from "@/components/clients/client-form";
import { PageHeader } from "@/components/shell/page-header";
import { requirePermission } from "@/lib/auth/session";
import { getClient, listProjects } from "@/lib/projects/queries";
import { stageLabel } from "@/lib/validation/projects";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Client" };

export default async function ClientPage({ params }: { params: Promise<{ clientId: string }> }) {
  const ctx = await requirePermission("projects.manage");
  const { clientId } = await params;
  const client = z.uuid().safeParse(clientId).success ? await getClient(ctx.studio.id, clientId) : null;
  if (!client) notFound();
  const projects = (await listProjects(ctx.studio.id)).filter((p) => p.project.clientId === client.id);

  return (
    <>
      <PageHeader title={client.name} route="/clients/[clientId]" />
      <ClientForm clientId={client.id} initial={{ name: client.name, email: client.email ?? "", phone: client.phone ?? "", address: client.address ?? "", notes: client.notes ?? "" }} />
      <section className="mt-12">
        <h2 className="text-2xl">Projects</h2>
        {projects.length === 0 ? (
          <p className="mt-3 text-muted-foreground">No projects for this client yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-border border-y border-border">
            {projects.map(({ project }) => (
              <li key={project.id}>
                <Link href={`/projects/${project.id}`} className="group flex items-baseline justify-between gap-4 py-3">
                  <span className="font-medium group-hover:underline group-hover:underline-offset-4">{project.name}</span>
                  <span className="text-sm text-muted-foreground">{stageLabel(project.stage)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
