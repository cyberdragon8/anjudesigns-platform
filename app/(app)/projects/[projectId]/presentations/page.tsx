import { and, desc, eq } from "drizzle-orm";
import { Breadcrumbs } from "@/components/shell/breadcrumbs";
import { ArrowUpRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Clients, PresentationForm } from "@/components/presentations/builder";
import { PageHeader } from "@/components/shell/page-header";
import { Panel, Pill } from "@/components/ui/panel";
import { db } from "@/lib/db";
import { presentations } from "@/lib/db/schema";
import { formatTimestamp } from "@/lib/format";
import { listMembers } from "@/lib/presentations/notify";
import { loadProject } from "@/lib/projects/load";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Presentations" };

export default async function PresentationsPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { ctx, project } = await loadProject(params);
  const [rows, members] = await Promise.all([
    db.select().from(presentations).where(and(eq(presentations.studioId, ctx.studio.id), eq(presentations.projectId, project.id))).orderBy(desc(presentations.createdAt)),
    listMembers(ctx.studio.id, project.id),
  ]);
  return (
    <>
      <Breadcrumbs items={[{ label: "Projects", href: "/projects" }, { label: project.name, href: `/projects/${project.id}` }, { label: "Presentations" }]} />
      <div>
        <PageHeader title="Presentations" intro="Show clients the moodboard, renders and selections, and collect their comments and approvals." route="/projects/[projectId]/presentations" />
      </div>
      {rows.length ? (
        <ul className="rise mb-10 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((p) => {
            const live = p.status === "published" && p.publishedAt ? `Published ${formatTimestamp(p.publishedAt)}` : null;
            return (
              <li key={p.id} className="card-link group relative flex min-h-44 flex-col justify-between gap-6 overflow-hidden rounded-2xl bg-card p-6 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] sm:p-7">
                <div className="flex items-start justify-between gap-4">
                  <Link href={`/projects/${project.id}/presentations/${p.id}`} className="min-w-0 break-words font-heading text-[1.75rem] leading-tight after:absolute after:inset-0 after:content-['']">
                    {p.title}
                  </Link>
                  <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-background text-brand transition-colors group-hover:bg-foreground group-hover:text-background">
                    <ArrowUpRight className="size-4" strokeWidth={1.6} />
                  </span>
                </div>
                <div>
                  <Pill tone={live ? "good" : "neutral"}>{live ?? "Draft, not visible to clients"}</Pill>
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
      <div className="rise grid gap-6 xl:grid-cols-[1fr_1.1fr]" style={{ animationDelay: "60ms" }}>
        <Panel title="New Presentation" className="self-start">
          <PresentationForm projectId={project.id} presentationId={null} initial={{ title: "", intro: "" }} />
        </Panel>
        <Panel title="Clients on This Project" description="Invited clients sign in with an emailed code and see every published presentation for this project. They never see costs or margin." className="self-start">
          <Clients projectId={project.id} members={members.map((m) => ({ id: m.id, name: m.name, email: m.email, phone: m.phone }))} />
        </Panel>
      </div>
    </>
  );
}
