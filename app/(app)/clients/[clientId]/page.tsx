import { ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ClientForm } from "@/components/clients/client-form";
import { PageHeader } from "@/components/shell/page-header";
import { Panel, Pill } from "@/components/ui/panel";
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
      <div className="grid items-start gap-6 sm:gap-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Panel className="rise">
          <ClientForm clientId={client.id} initial={{ name: client.name, email: client.email ?? "", phone: client.phone ?? "", address: client.address ?? "", notes: client.notes ?? "" }} />
        </Panel>
        <Panel className="rise overflow-hidden" title="Projects" flush={projects.length > 0}>
          {projects.length === 0 ? (
            <p className="text-muted-foreground">No projects for this client yet.</p>
          ) : (
            <ul className="divide-y divide-border/70">
              {projects.map(({ project }) => (
                <li key={project.id}>
                  <Link href={`/projects/${project.id}`} className="group flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-6 py-4 transition-colors hover:bg-background/60 sm:px-8">
                    <span className="font-heading text-xl leading-tight group-hover:underline group-hover:underline-offset-4">{project.name}</span>
                    <span className="flex items-center gap-2">
                      <Pill>{stageLabel(project.stage)}</Pill>
                      <ChevronRight aria-hidden className="size-4 text-muted-foreground" />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}
