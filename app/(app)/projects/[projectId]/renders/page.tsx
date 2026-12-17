import type { Metadata } from "next";
import Link from "next/link";
import { NewRender, RenderWatcher } from "@/components/renders/render-forms";
import { PageHeader } from "@/components/shell/page-header";
import { formatTimestamp } from "@/lib/format";
import { listInspiration } from "@/lib/inspiration/queries";
import { loadProject } from "@/lib/projects/load";
import { listRenders } from "@/lib/renders/generate";
import { RENDER_CAPTION } from "@/lib/renders/prompt";
import { roomReadiness } from "@/lib/renders/readiness";
import { loadSchedule } from "@/lib/selection/queries";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Renders" };

const baseText = { photo: "From a room photo", view: "From the 3D plan", none: "From a description" };

export default async function RendersPage({ params, searchParams }: { params: Promise<{ projectId: string }>; searchParams: Promise<{ room?: string }> }) {
  const { ctx, project } = await loadProject(params);
  const [renders, schedule, inspiration] = await Promise.all([listRenders(ctx.studio.id, project.id), loadSchedule(ctx.studio.id, project.id), listInspiration(ctx.studio.id, project.id)]);
  const requested = (await searchParams).room;
  const rooms = schedule.rooms.map((room) => ({
    id: room.id,
    name: room.name,
    ...(({ total, ready, missing, unavailable }) => ({ total, products: ready.map((r) => ({ item: r.slot, product: r.option.productName, supplier: r.option.supplierName })), missing, unavailable }))(roomReadiness(room.slots)),
    photos: inspiration.filter((i) => i.source === "photo" && i.roomId === room.id).map((i, n) => ({ id: i.id, label: i.title ?? `Photo ${n + 1}` })),
  }));
  const generating = renders.some((r) => r.status === "generating");

  return (
    <>
      {generating ? <RenderWatcher /> : null}
      <Link href={`/projects/${project.id}`} className="text-sm underline underline-offset-4">
        {project.name}
      </Link>
      <div className="mt-6">
        <PageHeader title="Renders" intro="Photoreal pictures of each room showing only the products selected from your suppliers." route="/projects/[projectId]/renders" />
      </div>

      {rooms.length === 0 ? (
        <p>
          This project has no rooms yet.{" "}
          <Link href={`/projects/${project.id}`} className="underline underline-offset-4">
            Add rooms on the project page
          </Link>{" "}
          first.
        </p>
      ) : (
        <>
          <section>
            <h2 className="mb-6 text-2xl">Make a Render</h2>
            <NewRender projectId={project.id} rooms={rooms} defaultRoomId={rooms.find((r) => r.id === requested)?.id ?? (rooms.length === 1 ? rooms[0].id : "")} />
          </section>

          {rooms.map((room) => {
            const mine = renders.filter((r) => r.roomId === room.id);
            if (!mine.length) return null;
            return (
              <section key={room.id} aria-label={`${room.name} renders`} className="mt-16">
                <h2 className="mb-4 text-3xl">{room.name}</h2>
                <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                  {mine.map((render, i) => (
                    <li key={render.id}>
                      <Link href={`/projects/${project.id}/renders/${render.id}`} className="group block">
                        {render.status === "ready" ? (
                          // eslint-disable-next-line @next/next/no-img-element -- private file served by our own route
                          <img src={`/api/renders/${render.id}/image`} alt={`Render of ${room.name}, version ${mine.length - i}`} loading="lazy" className="aspect-[4/3] w-full bg-muted object-cover transition-opacity group-hover:opacity-90" />
                        ) : (
                          <span className="flex aspect-[4/3] w-full items-center justify-center bg-muted px-4 text-center text-sm text-muted-foreground">{render.status === "generating" ? "Being made. This page updates by itself." : "Could not be made"}</span>
                        )}
                        <span className="mt-2 block font-medium group-hover:underline group-hover:underline-offset-4">Version {mine.length - i}</span>
                        <span className="block text-sm text-muted-foreground">
                          {render.editOfPathname ? "One item changed" : baseText[render.baseKind]}, {formatTimestamp(render.createdAt)}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
          {renders.some((r) => r.status === "ready") ? <p className="mt-12 max-w-3xl text-sm text-muted-foreground">{RENDER_CAPTION}</p> : null}
        </>
      )}
    </>
  );
}
