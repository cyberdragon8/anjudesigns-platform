import { and, desc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { AddSection, PresentationForm, PublishControls, SectionsList, ShareLinks } from "@/components/presentations/builder";
import { PageHeader } from "@/components/shell/page-header";
import { db } from "@/lib/db";
import { presentationEvents, presentations, shareLinks } from "@/lib/db/schema";
import { formatTimestamp } from "@/lib/format";
import { loadSections } from "@/lib/presentations/content";
import { linkState, linkStateText } from "@/lib/presentations/tokens";
import { loadProject } from "@/lib/projects/load";
import { listRooms } from "@/lib/projects/queries";
import { listRenders } from "@/lib/renders/generate";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Presentation" };

const kindText = { note: "Note", moodboard: "Moodboard and style", render: "Render", items: "Furniture and finishes" };
const eventText: Record<string, string> = { opened: "opened the presentation", commented: "left a comment", approved: "approved something", declined: "asked for changes" };
const stamp = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Australia/Brisbane" });

export default async function PresentationPage({ params }: { params: Promise<{ projectId: string; presentationId: string }> }) {
  const { ctx, project } = await loadProject(params);
  const { presentationId } = await params;
  const [presentation] = z.uuid().safeParse(presentationId).success ? await db.select().from(presentations).where(and(eq(presentations.studioId, ctx.studio.id), eq(presentations.id, presentationId))).limit(1) : [];
  if (!presentation || presentation.projectId !== project.id) notFound();

  const [sections, rooms, renders, links, events] = await Promise.all([
    loadSections(ctx.studio.id, project.id, presentation.id),
    listRooms(ctx.studio.id, project.id),
    listRenders(ctx.studio.id, project.id),
    db.select().from(shareLinks).where(and(eq(shareLinks.studioId, ctx.studio.id), eq(shareLinks.presentationId, presentation.id))).orderBy(desc(shareLinks.createdAt)),
    db.select().from(presentationEvents).where(and(eq(presentationEvents.studioId, ctx.studio.id), eq(presentationEvents.presentationId, presentation.id))).orderBy(desc(presentationEvents.createdAt)).limit(30),
  ]);
  const published = presentation.status === "published";
  const roomName = (id: string) => rooms.find((r) => r.id === id)?.name ?? "Room";
  const decisions = sections.flatMap((s) => [
    ...(s.decision ? [{ what: s.title, ...s.decision }] : []),
    ...(s.kind === "items" ? s.items.flatMap((i) => (i.decision ? [{ what: `${i.name} in ${s.title}`, ...i.decision }] : [])) : []),
  ]);

  return (
    <>
      <Link href={`/projects/${project.id}/presentations`} className="text-sm underline underline-offset-4">
        Presentations
      </Link>
      <div className="mt-6">
        <PageHeader title={presentation.title} intro={published && presentation.publishedAt ? `Published ${formatTimestamp(presentation.publishedAt)}. Clients can see this.` : "Draft. Clients cannot see this yet."} route="/projects/[projectId]/presentations/[presentationId]" />
      </div>

      <PublishControls projectId={project.id} presentationId={presentation.id} published={published} hasSections={sections.length > 0} />

      <section className="mt-14">
        <h2 className="mb-4 text-2xl">Sections</h2>
        {sections.length ? (
          <SectionsList
            presentationId={presentation.id}
            sections={sections.map((s) => ({
              id: s.id,
              title: s.title,
              kind: kindText[s.kind],
              detail: s.kind === "items" ? (s.items.length === 1 ? "1 item" : `${s.items.length} items`) : s.kind === "moodboard" ? (s.imageIds.length === 1 ? "1 image" : `${s.imageIds.length} images`) : s.kind === "render" && !s.renderId ? "render no longer available" : "",
              comments: s.comments.map((c) => ({ id: c.id, author: c.author, fromStudio: c.fromStudio, body: c.body, when: stamp.format(new Date(c.at)) })),
            }))}
          />
        ) : (
          <p className="text-muted-foreground">No sections yet. Add the first one below.</p>
        )}
        <h3 className="mb-4 mt-10 text-xl">Add a Section</h3>
        <AddSection presentationId={presentation.id} rooms={rooms.map((r) => ({ id: r.id, name: r.name }))} renders={renders.filter((r) => r.status === "ready").map((r) => ({ id: r.id, label: `${roomName(r.roomId)}, made ${formatTimestamp(r.createdAt)}` }))} />
      </section>

      <section className="mt-16 border-t border-border pt-12">
        <h2 className="mb-4 text-2xl">Client Decisions</h2>
        {decisions.length ? (
          <ul className="max-w-3xl divide-y divide-border border-y border-border">
            {decisions.map((d) => (
              <li key={d.what} className="py-3">
                <span className="font-medium">{d.what}:</span> {d.decision === "approved" ? "Approved" : "Changes asked for"} by {d.by}, {stamp.format(new Date(d.at))}
                {d.note ? <span className="block text-sm text-muted-foreground">{d.note}</span> : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">No decisions yet.</p>
        )}
      </section>

      <section className="mt-16 border-t border-border pt-12">
        <h2 className="text-2xl">One Time Links</h2>
        <p className="mb-6 mt-2 max-w-2xl text-muted-foreground">A private link that opens this presentation once, with no sign in. Use it for someone who is not an invited client, or to present on a shared iPad.</p>
        <ShareLinks
          presentationId={presentation.id}
          published={published}
          links={links.map((l) => {
            const state = linkState(l);
            return { id: l.id, recipient: l.recipient, status: state === "ok" ? `${linkStateText.ok}, expires ${formatTimestamp(l.expiresAt)}` : state === "used" && l.usedAt ? `Opened ${formatTimestamp(l.usedAt)}` : linkStateText[state], canCancel: state === "ok" || state === "used" };
          })}
        />
      </section>

      <section className="mt-16 border-t border-border pt-12">
        <h2 className="mb-6 text-2xl">Details</h2>
        <PresentationForm projectId={project.id} presentationId={presentation.id} initial={{ title: presentation.title, intro: presentation.intro ?? "" }} />
      </section>

      <section className="mt-16 border-t border-border pt-12">
        <h2 className="mb-4 text-2xl">Activity</h2>
        {events.length ? (
          <ul aria-label="Client activity" className="max-w-3xl space-y-1 text-[15px]">
            {events.map((e) => (
              <li key={e.id}>
                <span className="text-muted-foreground">{stamp.format(e.createdAt)}</span> {e.viewerName} {eventText[e.kind] ?? e.kind}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">No one has opened this yet.</p>
        )}
      </section>
    </>
  );
}
