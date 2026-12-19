import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { StoredImage, Swatches } from "@/components/inspiration/image";
import { ItemForm, PendingWatcher } from "@/components/inspiration/item-form";
import { SectionHeader } from "@/components/shell/page-header";
import { Panel } from "@/components/ui/panel";
import { formatTimestamp } from "@/lib/format";
import { getInspirationItem } from "@/lib/inspiration/queries";
import { loadProject } from "@/lib/projects/load";
import { listRooms } from "@/lib/projects/queries";
import { loadRoomJourneys } from "@/lib/projects/room-journey-data";
import { sourceLabels } from "@/lib/validation/inspiration";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Inspiration Image" };

export default async function InspirationItemPage({ params }: { params: Promise<{ projectId: string; itemId: string }> }) {
  const { ctx, project } = await loadProject(params);
  const { itemId } = await params;
  const item = z.uuid().safeParse(itemId).success ? await getInspirationItem(ctx.studio.id, itemId) : null;
  if (!item || item.projectId !== project.id) notFound();
  const [rooms, journeys] = await Promise.all([listRooms(ctx.studio.id, project.id), loadRoomJourneys(ctx.studio.id, project.id)]);
  // Each room's next step once this image is filed under it. The image itself counts as the room's inspiration.
  const nextByRoom = Object.fromEntries(
    [...journeys].flatMap(([roomId, j]) => {
      const step = j.steps.find((s) => !s.done && s.key !== "inspiration");
      return step ? [[roomId, { action: step.action, href: step.href }]] : [];
    }),
  );
  const back = `/projects/${project.id}/inspiration`;
  const a = item.analysis;
  const host = item.sourceUrl ? new URL(item.sourceUrl).hostname.replace(/^www\./, "") : null;

  return (
    <>
      {item.status === "pending" ? <PendingWatcher /> : null}
      <SectionHeader back={{ href: back, label: "Back to Inspiration" }} title={item.title ?? sourceLabels[item.source]} intro={`${sourceLabels[item.source]}, added ${formatTimestamp(item.createdAt)}`} route="/projects/[projectId]/inspiration/[itemId]" />
      <div className="grid items-start gap-5 lg:grid-cols-[1.25fr_1fr] lg:gap-6">
        <figure className="rise">
          <div className="overflow-hidden rounded-xl bg-card shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06]">
            <StoredImage itemId={item.id} alt={a?.description ?? item.title ?? "Inspiration image"} className="block max-h-[80vh] w-full object-contain" />
          </div>
          {item.sourceUrl && host ? (
            <p className="mt-3 text-sm">
              <a href={item.sourceUrl} target="_blank" rel="noreferrer" className="underline underline-offset-4">
                Open the original on {host}
              </a>
            </p>
          ) : null}
          {item.prompt ? <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Made from the description: {item.prompt}</p> : null}
        </figure>
        <div className="grid content-start gap-5">
          <Panel title={item.source === "photo" ? "What Is There Now" : "What Is in the Picture"}>
            {item.status === "pending" ? (
              <p role="status" className="text-muted-foreground">
                This image is being looked at. The page updates by itself.
              </p>
            ) : null}
            {item.status === "failed" ? <p className="text-muted-foreground">This image could not be analysed. You can still use it on the moodboard.</p> : null}
            {a ? (
              <dl className="grid gap-x-5 gap-y-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <dt className="sr-only">Description</dt>
                  <dd className="text-[15px] leading-relaxed">{a.description}</dd>
                </div>
                <div>
                  <dt className="eyebrow mb-0.5">Style</dt>
                  <dd>{a.styleTags.join(", ") || "Not identified"}</dd>
                </div>
                <div>
                  <dt className="eyebrow mb-0.5">Mood</dt>
                  <dd>{a.mood || "Not identified"}</dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="eyebrow mb-0.5">Materials</dt>
                  <dd>{a.materials.join(", ") || "Not identified"}</dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="eyebrow mb-1.5">Colours</dt>
                  <dd>
                    <Swatches palette={a.palette} />
                  </dd>
                </div>
              </dl>
            ) : null}
          </Panel>
          <Panel title="Details">
            <ItemForm projectId={project.id} itemId={item.id} rooms={rooms.map((r) => ({ id: r.id, name: r.name }))} initial={{ note: item.note ?? "", roomId: item.roomId ?? "", onMoodboard: item.onMoodboard }} backHref={back} nextByRoom={nextByRoom} />
          </Panel>
        </div>
      </div>
    </>
  );
}
