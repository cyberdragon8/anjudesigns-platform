import { and, desc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { Clients, PresentationForm } from "@/components/presentations/builder";
import { PageHeader } from "@/components/shell/page-header";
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
      <Link href={`/projects/${project.id}`} className="text-sm underline underline-offset-4">
        {project.name}
      </Link>
      <div className="mt-6">
        <PageHeader title="Presentations" intro="Show clients the moodboard, renders and selections, and collect their comments and approvals." route="/projects/[projectId]/presentations" />
      </div>
      {rows.length ? (
        <ul className="rise mb-14 divide-y divide-border border-y border-border">
          {rows.map((p) => (
            <li key={p.id} className="flex flex-wrap items-baseline justify-between gap-4 py-4">
              <Link href={`/projects/${project.id}/presentations/${p.id}`} className="font-medium underline-offset-4 hover:underline">
                {p.title}
              </Link>
              <span className="text-sm text-muted-foreground">{p.status === "published" && p.publishedAt ? `Published ${formatTimestamp(p.publishedAt)}` : "Draft, not visible to clients"}</span>
            </li>
          ))}
        </ul>
      ) : null}
      <section>
        <h2 className="mb-6 text-2xl">New Presentation</h2>
        <PresentationForm projectId={project.id} presentationId={null} initial={{ title: "", intro: "" }} />
      </section>
      <section className="mt-16 border-t border-border pt-12">
        <h2 className="text-2xl">Clients on This Project</h2>
        <p className="mb-6 mt-2 max-w-2xl text-muted-foreground">Invited clients sign in with an emailed code and see every published presentation for this project. They never see costs or margin.</p>
        <Clients projectId={project.id} members={members.map((m) => ({ id: m.id, name: m.name, email: m.email, phone: m.phone }))} />
      </section>
    </>
  );
}
