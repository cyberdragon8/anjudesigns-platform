import type { Metadata } from "next";
import Link from "next/link";
import { Swatches } from "@/components/inspiration/image";
import { BoardEditor } from "@/components/moodboard/board-editor";
import { secondAction } from "@/components/projects/workspace/ui";
import { SectionHeader } from "@/components/shell/page-header";
import type { BoardImages } from "@/components/moodboard/board-view";
import { boardFor, loadBoardSources } from "@/lib/moodboards/queries";
import { loadProject } from "@/lib/projects/load";
import { listRooms } from "@/lib/projects/queries";
import { cn } from "@/lib/utils";

// Every screen here needs the signed-in session, so it renders on the server per request.
export const instant = false;

export const metadata: Metadata = { title: "Moodboard" };

export default async function MoodboardPage({ params, searchParams }: { params: Promise<{ projectId: string }>; searchParams: Promise<{ room?: string }> }) {
  const { ctx, project } = await loadProject(params);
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
      <SectionHeader
        eyebrow="Moodboard"
        title={title}
        intro={room ? `The ${room.name} board. Arrange it here, then share it in a presentation.` : "The whole project on one board. Arrange it here, then share it in a presentation."}
        route="/projects/[projectId]/moodboard"
      >
        <Link href={back} className={secondAction}>
          Open Inspiration
        </Link>
      </SectionHeader>

      {rooms.length ? (
        <nav aria-label="Boards" className="-mt-1 mb-4 max-w-full overflow-x-auto overscroll-x-contain [scrollbar-width:none]">
          <ul className="flex w-max items-center gap-x-4 text-sm">
            <li aria-hidden className="text-muted-foreground">
              Board
            </li>
            {[{ id: null as string | null, name: "Whole Project" }, ...rooms.map((r) => ({ id: r.id as string | null, name: r.name }))].map((r) => {
              const current = (room?.id ?? null) === r.id;
              return (
                <li key={r.id ?? "project"}>
                  <Link href={scopeLink(r.id)} aria-current={current ? "page" : undefined} className={cn("inline-flex h-11 items-center whitespace-nowrap transition-colors pointer-fine:h-8", current ? "font-medium text-foreground underline decoration-2 underline-offset-[6px]" : "text-muted-foreground hover:text-foreground")}>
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
        <section className="rise mt-6 grid gap-5 rounded-[0.875rem] bg-card p-5 shadow-[var(--shadow-soft)] ring-1 ring-foreground/[0.06] lg:grid-cols-[1.5fr_1fr] lg:gap-8" aria-label="Style summary">
          <div>
            <p className="eyebrow mb-1.5">Design Direction</p>
            <p className="max-w-2xl text-[15px] leading-relaxed">{sources.summary}</p>
          </div>
          <div className="grid content-start gap-3 border-t border-border/70 pt-4 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
            <Swatches palette={sources.palette} />
            {sources.materials.length ? (
              <p className="text-sm leading-relaxed">
                <span className="font-medium">Materials:</span> {sources.materials.join(", ")}
              </p>
            ) : null}
          </div>
        </section>
      ) : null}
    </>
  );
}
