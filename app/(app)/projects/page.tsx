import type { Metadata } from "next";
import { FolderKanban, Plus } from "lucide-react";
import Link from "next/link";
import { ProjectCard } from "@/components/projects/project-card";
import { PageHeader } from "@/components/shell/page-header";
import { EmptyState } from "@/components/ui/panel";
import { requirePermission } from "@/lib/auth/session";
import { formatTimestamp } from "@/lib/format";
import { projectCovers } from "@/lib/projects/covers";
import { listProjects } from "@/lib/projects/queries";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Projects" };

export default async function ProjectsPage() {
  const ctx = await requirePermission("projects.manage");
  const rows = await listProjects(ctx.studio.id);

  const covers = await projectCovers(ctx.studio.id, rows.map((r) => r.project.id));

  return (
    <>
      <PageHeader title="Projects" intro="Every job your studio is working on, newest activity first." route="/projects">
        <Link href="/projects/new" className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-5 font-medium text-primary-foreground">
          <Plus aria-hidden className="size-4" />
          New Project
        </Link>
      </PageHeader>
      {rows.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="Start Your First Project"
          action={
            <Link href="/projects/new" className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-5 font-medium text-primary-foreground">
              <Plus aria-hidden className="size-4" />
              New Project
            </Link>
          }
        >
          Upload a client proposal or specification and the details are drafted for you, or enter them yourself.
        </EmptyState>
      ) : (
        <ul aria-label="Projects" className="rise grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map(({ project, clientName }) => (
            <li key={project.id}>
              <ProjectCard
                p={{
                  id: project.id,
                  name: project.name,
                  clientName,
                  stage: project.stage,
                  budgetCents: project.budgetCents,
                  rooms: covers.get(project.id)?.rooms ?? 0,
                  cover: covers.get(project.id)?.cover ?? null,
                  updated: formatTimestamp(project.updatedAt),
                }}
              />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
