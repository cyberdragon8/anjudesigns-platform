import type { Metadata } from "next";
import { Breadcrumbs } from "@/components/shell/breadcrumbs";
import Link from "next/link";
import { NewRender, RenderWatcher } from "@/components/renders/render-forms";
import { PageHeader } from "@/components/shell/page-header";
import { Panel } from "@/components/ui/panel";
import { formatTimestamp } from "@/lib/format";
import { listInspiration } from "@/lib/inspiration/queries";
import { loadProject } from "@/lib/projects/load";
import { listRenders } from "@/lib/renders/generate";
import { RENDER_CAPTION } from "@/lib/renders/prompt";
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
    selected: room.slots.filter((s) => s.options.some((o) => o.selected && o.available && !o.discontinued)).length,
    photos: inspiration.filter((i) => i.source === "photo" && i.roomId === room.id).map((i, n) => ({ id: i.id, label: i.title ?? `Photo ${n + 1}` })),
  }));
  const generating = renders.some((r) => r.status === "generating");

  return (
    <>
      {generating ? <RenderWatcher /> : null}
      <Breadcrumbs items={[{ label: "Projects", href: "/projects" }, { label: project.name, href: `/projects/${project.id}` }, { label: "Renders" }]} />
      <div>
        <PageHeader title="Renders" intro="Photoreal pictures of each room with the selected products and style." route="/projects/[projectId]/renders" />
      </div>

      {rooms.length === 0 ? (
        <p className="rise rounded-2xl border border-dashed border-foreground/15 bg-card/60 px-6 py-8 text-[17px] leading-relaxed sm:px-8">
          This project has no rooms yet.{" "}
          <Link href={`/projects/${project.id}`} className="underline underline-offset-4">
            Add rooms on the project page
          </Link>{" "}
          first.
        </p>
      ) : (
        <>
          <Panel title="Make a Render" className="rise">
            <NewRender projectId={project.id} rooms={rooms} defaultRoomId={rooms.find((r) => r.id === requested)?.id ?? (rooms.length === 1 ? rooms[0].id : "")} />
          </Panel>

          {rooms.map((room) => {
            const mine = renders.filter((r) => r.roomId === room.id);
            if (!mine.length) return null;
            return (
              <section key={room.id} aria-label={`${room.name} renders`} className="rise mt-16">
                <h2 className="mb-6 text-[2.25rem] sm:text-[2.75rem]">{room.name}</h2>
                <ul className="grid gap-x-6 gap-y-10 sm:grid-cols-2 xl:grid-cols-3">
                  {mine.map((render, i) => (
                    <li key={render.id}>
                      <Link href={`/projects/${project.id}/renders/${render.id}`} className="group block">
                        <span className="card-link block overflow-hidden rounded-2xl bg-card shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06]">
                          {render.status === "ready" ? (
                            // eslint-disable-next-line @next/next/no-img-element -- private file served by our own route
                            <img src={`/api/renders/${render.id}/image`} alt={`Render of ${room.name}, version ${mine.length - i}`} loading="lazy" className="aspect-[4/3] w-full bg-muted object-cover transition-transform duration-700 group-hover:scale-[1.03]" />
                          ) : (
                            <span className={`flex aspect-[4/3] w-full items-center justify-center px-6 text-center text-sm ${render.status === "generating" ? "bg-[linear-gradient(135deg,#ebe7df,#d9d2c5)] text-foreground/80" : "bg-muted text-muted-foreground"}`}>{render.status === "generating" ? "Being made. This page updates by itself." : "Could not be made"}</span>
                          )}
                        </span>
                        <span className="mt-4 block font-heading text-[1.5rem] leading-tight">Version {mine.length - i}</span>
                        <span className="mt-0.5 block text-sm text-muted-foreground">
                          {render.editOfPathname ? "One item changed" : baseText[render.baseKind]}, {formatTimestamp(render.createdAt)}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
          {renders.some((r) => r.status === "ready") ? <p className="mt-14 max-w-3xl border-t border-foreground/10 pt-6 text-sm leading-relaxed text-muted-foreground">{RENDER_CAPTION}</p> : null}
        </>
      )}
    </>
  );
}
