import type { Metadata } from "next";
import { Breadcrumbs } from "@/components/shell/breadcrumbs";
import { notFound } from "next/navigation";
import { z } from "zod";
import { StoredImage, Swatches } from "@/components/inspiration/image";
import { ItemForm, PendingWatcher } from "@/components/inspiration/item-form";
import { PageHeader } from "@/components/shell/page-header";
import { Panel } from "@/components/ui/panel";
import { formatTimestamp } from "@/lib/format";
import { getInspirationItem } from "@/lib/inspiration/queries";
import { loadProject } from "@/lib/projects/load";
import { listRooms } from "@/lib/projects/queries";
import { sourceLabels } from "@/lib/validation/inspiration";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Inspiration Image" };

export default async function InspirationItemPage({ params }: { params: Promise<{ projectId: string; itemId: string }> }) {
  const { ctx, project } = await loadProject(params);
  const { itemId } = await params;
  const item = z.uuid().safeParse(itemId).success ? await getInspirationItem(ctx.studio.id, itemId) : null;
  if (!item || item.projectId !== project.id) notFound();
  const rooms = await listRooms(ctx.studio.id, project.id);
  const back = `/projects/${project.id}/inspiration`;
  const a = item.analysis;
  const host = item.sourceUrl ? new URL(item.sourceUrl).hostname.replace(/^www\./, "") : null;

  return (
    <>
      {item.status === "pending" ? <PendingWatcher /> : null}
      <Breadcrumbs items={[{ label: "Projects", href: "/projects" }, { label: project.name, href: `/projects/${project.id}` }, { label: "Inspiration", href: back }, { label: item.title ?? "Inspiration Image" }]} />
      <div>
        <PageHeader title={item.title ?? sourceLabels[item.source]} intro={`${sourceLabels[item.source]}, added ${formatTimestamp(item.createdAt)}`} route="/projects/[projectId]/inspiration/[itemId]" />
      </div>
      <div className="grid items-start gap-8 lg:grid-cols-[1.25fr_1fr] lg:gap-10">
        <figure className="rise">
          <div className="overflow-hidden rounded-3xl bg-card shadow-[var(--shadow-lift)] ring-1 ring-foreground/[0.06]">
            <StoredImage itemId={item.id} alt={a?.description ?? item.title ?? "Inspiration image"} className="block max-h-[80vh] w-full object-contain" />
          </div>
          {item.sourceUrl && host ? (
            <p className="mt-4 text-sm">
              <a href={item.sourceUrl} target="_blank" rel="noreferrer" className="underline underline-offset-4">
                Open the original on {host}
              </a>
            </p>
          ) : null}
          {item.prompt ? <p className="mt-3 text-sm leading-relaxed text-muted-foreground">Made from the description: {item.prompt}</p> : null}
        </figure>
        <div className="grid content-start gap-6">
          <Panel title={item.source === "photo" ? "What Is There Now" : "What AI Sees"}>
            {item.status === "pending" ? (
              <p role="status" className="text-muted-foreground">
                This image is being looked at. The page updates by itself.
              </p>
            ) : null}
            {item.status === "failed" ? <p className="text-muted-foreground">This image could not be analysed. You can still use it on the moodboard.</p> : null}
            {a ? (
              <dl className="grid gap-5 sm:grid-cols-2">
                <div className="border-b border-border/70 pb-5 sm:col-span-2">
                  <dt className="sr-only">Description</dt>
                  <dd className="font-heading text-[1.35rem] leading-snug">{a.description}</dd>
                </div>
                <div>
                  <dt className="eyebrow mb-1.5">Style</dt>
                  <dd>{a.styleTags.join(", ") || "Not identified"}</dd>
                </div>
                <div>
                  <dt className="eyebrow mb-1.5">Mood</dt>
                  <dd>{a.mood || "Not identified"}</dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="eyebrow mb-1.5">Materials</dt>
                  <dd>{a.materials.join(", ") || "Not identified"}</dd>
                </div>
                <div className="border-t border-border/70 pt-5 sm:col-span-2">
                  <dt className="eyebrow mb-3">Colours</dt>
                  <dd>
                    <Swatches palette={a.palette} />
                  </dd>
                </div>
              </dl>
            ) : null}
          </Panel>
          <Panel title="Details">
            <ItemForm projectId={project.id} itemId={item.id} rooms={rooms.map((r) => ({ id: r.id, name: r.name }))} initial={{ note: item.note ?? "", roomId: item.roomId ?? "", onMoodboard: item.onMoodboard }} backHref={back} />
          </Panel>
        </div>
      </div>
    </>
  );
}
