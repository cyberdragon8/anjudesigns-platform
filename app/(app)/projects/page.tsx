import type { Metadata } from "next";
import { FolderKanban, Plus } from "lucide-react";
import Link from "next/link";
import { ProjectCard } from "@/components/projects/project-card";
import { PageHeader } from "@/components/shell/page-header";
import { EmptyState } from "@/components/ui/panel";
import { requirePermission } from "@/lib/auth/session";
import { formatTimestamp } from "@/lib/format";
import { projectCovers } from "@/lib/projects/covers";
import { listDesigners } from "@/lib/projects/designers";
import { listProjects } from "@/lib/projects/queries";
import { cn } from "@/lib/utils";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Projects" };

export default async function ProjectsPage({ searchParams }: PageProps<"/projects">) {
  const ctx = await requirePermission("projects.manage");
  const [all, designers, query] = await Promise.all([listProjects(ctx.studio.id), listDesigners(ctx.studio.id), searchParams]);
  // Filter by the designer in charge: "me", "none" for unassigned, or one person's id.
  const picked = typeof query.designer === "string" ? query.designer : "";
  const who = picked === "me" ? ctx.user.id : picked;
  const rows = !who ? all : who === "none" ? all.filter((r) => !r.project.assignedTo) : all.filter((r) => r.project.assignedTo === who);
  const names = new Map(designers.map((d) => [d.id, d.name]));
  const filters = [
    { key: "", label: "All", count: all.length },
    { key: "me", label: "Mine", count: all.filter((r) => r.project.assignedTo === ctx.user.id).length },
    ...designers.filter((d) => d.id !== ctx.user.id).map((d) => ({ key: d.id, label: d.name, count: all.filter((r) => r.project.assignedTo === d.id).length })),
    { key: "none", label: "Unassigned", count: all.filter((r) => !r.project.assignedTo).length },
  ].filter((f) => f.key === "" || f.key === "me" || f.count > 0);

  const covers = await projectCovers(ctx.studio.id, rows.map((r) => r.project.id));

  return (
    <>
      <PageHeader title="Projects" intro="Every job your studio is working on, newest activity first." route="/projects">
        <Link href="/projects/new" className="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-5 font-medium text-primary-foreground">
          <Plus aria-hidden className="size-4" />
          New Project
        </Link>
      </PageHeader>
      {all.length > 0 ? (
        <nav aria-label="Filter by designer" className="rise mb-6 flex flex-wrap gap-2">
          {filters.map((f) => (
            <Link
              key={f.key || "all"}
              href={f.key ? `/projects?designer=${f.key}` : "/projects"}
              aria-current={picked === f.key ? "page" : undefined}
              className={cn(
                "inline-flex h-9 items-center gap-2 rounded-full px-4 text-sm font-medium ring-1 ring-inset transition-colors pointer-coarse:h-11",
                picked === f.key ? "bg-foreground text-background ring-foreground" : "ring-foreground/15 hover:bg-muted",
              )}
            >
              {f.label}
              <span className={picked === f.key ? "text-background/70" : "text-muted-foreground"}>{f.count}</span>
            </Link>
          ))}
        </nav>
      ) : null}
      {all.length > 0 && rows.length === 0 ? <p className="rise text-sm text-muted-foreground">No projects for this designer yet.</p> : null}
      {all.length === 0 ? (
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
                  updated: [formatTimestamp(project.updatedAt), project.assignedTo ? names.get(project.assignedTo) : null].filter(Boolean).join(", "),
                }}
              />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
