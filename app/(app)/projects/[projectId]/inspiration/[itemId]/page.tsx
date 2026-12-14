import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { StoredImage, Swatches } from "@/components/inspiration/image";
import { ItemForm, PendingWatcher } from "@/components/inspiration/item-form";
import { PageHeader } from "@/components/shell/page-header";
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
      <Link href={back} className="text-sm underline underline-offset-4">
        Inspiration
      </Link>
      <div className="mt-6">
        <PageHeader title={item.title ?? sourceLabels[item.source]} intro={`${sourceLabels[item.source]}, added ${formatTimestamp(item.createdAt)}`} route="/projects/[projectId]/inspiration/[itemId]" />
      </div>
      <div className="grid gap-10 lg:grid-cols-[1.2fr_1fr]">
        <div>
          <StoredImage itemId={item.id} alt={a?.description ?? item.title ?? "Inspiration image"} className="w-full object-contain" />
          {item.sourceUrl && host ? (
            <p className="mt-3 text-sm">
              <a href={item.sourceUrl} target="_blank" rel="noreferrer" className="underline underline-offset-4">
                Open the original on {host}
              </a>
            </p>
          ) : null}
          {item.prompt ? <p className="mt-3 text-sm text-muted-foreground">Made from the description: {item.prompt}</p> : null}
        </div>
        <div className="grid content-start gap-10">
          <section>
            <h2 className="text-2xl">{item.source === "photo" ? "What Is There Now" : "What AI Sees"}</h2>
            {item.status === "pending" ? (
              <p role="status" className="mt-3 text-muted-foreground">
                This image is being looked at. The page updates by itself.
              </p>
            ) : null}
            {item.status === "failed" ? <p className="mt-3 text-muted-foreground">This image could not be analysed. You can still use it on the moodboard.</p> : null}
            {a ? (
              <dl className="mt-3 grid gap-4">
                <div>
                  <dt className="sr-only">Description</dt>
                  <dd className="leading-relaxed">{a.description}</dd>
                </div>
                <div>
                  <dt className="text-sm font-semibold">Style</dt>
                  <dd>{a.styleTags.join(", ") || "Not identified"}</dd>
                </div>
                <div>
                  <dt className="text-sm font-semibold">Mood</dt>
                  <dd>{a.mood || "Not identified"}</dd>
                </div>
                <div>
                  <dt className="text-sm font-semibold">Materials</dt>
                  <dd>{a.materials.join(", ") || "Not identified"}</dd>
                </div>
                <div>
                  <dt className="mb-2 text-sm font-semibold">Colours</dt>
                  <dd>
                    <Swatches palette={a.palette} />
                  </dd>
                </div>
              </dl>
            ) : null}
          </section>
          <section>
            <h2 className="mb-4 text-2xl">Details</h2>
            <ItemForm projectId={project.id} itemId={item.id} rooms={rooms.map((r) => ({ id: r.id, name: r.name }))} initial={{ note: item.note ?? "", roomId: item.roomId ?? "", onMoodboard: item.onMoodboard }} backHref={back} />
          </section>
        </div>
      </div>
    </>
  );
}
