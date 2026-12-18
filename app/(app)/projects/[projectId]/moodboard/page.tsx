import type { Metadata } from "next";
import { Breadcrumbs } from "@/components/shell/breadcrumbs";
import Link from "next/link";
import { Swatches } from "@/components/inspiration/image";
import { BoardEditor } from "@/components/moodboard/board-editor";
import type { BoardImages } from "@/components/moodboard/board-view";
import { boardFor, loadBoardSources } from "@/lib/moodboards/queries";
import { loadProject } from "@/lib/projects/load";
import { listRooms } from "@/lib/projects/queries";
import { cn } from "@/lib/utils";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Moodboard" };

export default async function MoodboardPage({ params, searchParams }: { params: Promise<{ projectId: string }>; searchParams: Promise<{ room?: string }> }) {
  const { ctx, project, client } = await loadProject(params);
  const rooms = await listRooms(ctx.studio.id, project.id);
  const requested = (await searchParams).room;
  const room = rooms.find((r) => r.id === requested) ?? null;
  const sources = await loadBoardSources(ctx.studio.id, project.id, room?.id ?? null);
  const title = room ? room.name : project.name;
  const board = await boardFor(ctx.studio.id, project.id, room?.id ?? null, title, sources);
  const back = `/projects/${project.id}/inspiration${room ? `?room=${room.id}` : ""}`;

  const images: BoardImages = {};
  for (const i of sources.images) images[i.id] = `/api/inspiration/${i.id}/image`;
  for (const p of sources.products) images[p.id] = p.image;
  // A picture placed earlier and since taken off the moodboard still shows to the studio, so it can be removed.
  for (const item of board.doc.items) if (item.kind === "inspiration" && item.refId && !(item.refId in images)) images[item.refId] = `/api/inspiration/${item.refId}/image`;

  const pdfHref = `/api/projects/${project.id}/moodboard-pdf${room ? `?room=${room.id}` : ""}`;
  const scopeLink = (id: string | null) => `/projects/${project.id}/moodboard${id ? `?room=${id}` : ""}`;

  return (
    <>
      <Breadcrumbs items={[{ label: "Projects", href: "/projects" }, { label: project.name, href: `/projects/${project.id}` }, { label: "Inspiration", href: back }, { label: "Moodboard" }]} />
      <header className="rise mb-8 mt-10 max-w-4xl">
        <p className="eyebrow text-brand">Moodboard</p>
        <h1 className="mt-4 text-[3.25rem] leading-[0.95] break-words sm:text-7xl lg:text-8xl">{title}</h1>
        <p className="mt-5 text-[17px] text-muted-foreground">{[room ? project.name : null, client?.name].filter(Boolean).join(", ")}</p>
      </header>

      {rooms.length ? (
        <nav aria-label="Boards" className="mb-6 w-fit max-w-full overflow-x-auto rounded-full bg-card p-1.5 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] [scrollbar-width:none]">
          <ul className="flex w-max gap-1">
            {[{ id: null as string | null, name: "Whole Project" }, ...rooms.map((r) => ({ id: r.id as string | null, name: r.name }))].map((r) => {
              const current = (room?.id ?? null) === r.id;
              return (
                <li key={r.id ?? "project"}>
                  <Link href={scopeLink(r.id)} aria-current={current ? "page" : undefined} className={cn("inline-flex h-11 items-center rounded-full px-4 text-sm font-medium whitespace-nowrap transition-colors pointer-fine:h-9", current ? "bg-foreground text-background" : "text-foreground/80 hover:bg-muted")}>
                    {r.name}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      ) : null}

      <section className="rise" aria-label="Arrange the moodboard">
        {/* Keyed by scope so switching rooms starts a fresh editor with its own history. */}
        <BoardEditor
          key={room?.id ?? "project"}
          projectId={project.id}
          roomId={room?.id ?? null}
          initial={board.doc}
          saved={board.saved}
          images={images}
          tray={{ images: sources.images, products: sources.products, palette: sources.palette }}
          pdfHref={pdfHref}
          boardName={`${title} moodboard`}
        />
      </section>

      {sources.summary ? (
        <section className="rise mt-14 grid gap-8 rounded-3xl bg-card p-6 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] sm:p-10 lg:grid-cols-[1.5fr_1fr] lg:gap-14" aria-label="Style summary">
          <p className="max-w-2xl font-heading text-[1.75rem] leading-snug sm:text-[2.1rem]">{sources.summary}</p>
          <div className="grid content-start gap-6 border-t border-border/70 pt-6 lg:border-l lg:border-t-0 lg:pl-10 lg:pt-0">
            <Swatches palette={sources.palette} size="size-10" />
            {sources.materials.length ? (
              <p className="text-sm leading-relaxed">
                <span className="font-semibold">Materials:</span> {sources.materials.join(", ")}
              </p>
            ) : null}
          </div>
        </section>
      ) : null}
    </>
  );
}
