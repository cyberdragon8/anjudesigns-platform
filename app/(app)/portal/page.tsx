import { and, desc, eq, inArray } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/shell/page-header";
import { requireContext } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { presentations, projectMembers, projects } from "@/lib/db/schema";
import { formatTimestamp } from "@/lib/format";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Your Presentations" };

// What an invited client sees after signing in: the published presentations for their projects, and nothing else.
export default async function PortalPage() {
  const ctx = await requireContext();
  const mine = await db.select({ projectId: projectMembers.projectId }).from(projectMembers).where(and(eq(projectMembers.studioId, ctx.studio.id), eq(projectMembers.userId, ctx.user.id)));
  const rows = mine.length
    ? await db
        .select({ id: presentations.id, title: presentations.title, publishedAt: presentations.publishedAt, projectName: projects.name })
        .from(presentations)
        .innerJoin(projects, eq(presentations.projectId, projects.id))
        .where(and(eq(presentations.studioId, ctx.studio.id), eq(presentations.status, "published"), inArray(presentations.projectId, mine.map((m) => m.projectId))))
        .orderBy(desc(presentations.publishedAt))
    : [];
  return (
    <>
      <PageHeader title="Your Presentations" intro={`From ${ctx.studio.name}. Open one to look through it, leave comments and approve or ask for changes.`} route="/portal" />
      {rows.length ? (
        <ul className="rise divide-y divide-border border-y border-border">
          {rows.map((p) => (
            <li key={p.id}>
              <Link href={`/present/view/${p.id}`} className="group flex flex-wrap items-baseline justify-between gap-4 py-5">
                <span>
                  <span className="font-heading text-2xl group-hover:underline group-hover:underline-offset-4">{p.title}</span>
                  <span className="block text-sm text-muted-foreground">{p.projectName}</span>
                </span>
                <span className="text-sm text-muted-foreground">{p.publishedAt ? `Shared ${formatTimestamp(p.publishedAt)}` : ""}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground">Nothing has been shared with you yet. You will get an email when your designer shares a presentation.</p>
      )}
    </>
  );
}
